import {SUMMARY_PNL_LEAF_LINES,deriveSummaryPnl,type SummaryPnlLeafLine} from './xero-summary-pnl-mapping.ts';
import {parseSummaryDirectory,parseSummaryHistory,validMappingScope} from './xero-summary-mapping-wire.ts';
import {summaryMappingAdapter} from './xero-summary-mapping-adapter.ts';
import {xeroDay} from './xero-accounting-reader.ts';
export type SummaryReportScope={storeId:string;connectionId:string;from:string;to:string;currency:string};
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const minor=(v:unknown):v is string=>typeof v==='string'&&/^-?(0|[1-9][0-9]{0,15})$/.test(v)&&v!=='-0'&&BigInt(v)>=BigInt(Number.MIN_SAFE_INTEGER)&&BigInt(v)<=BigInt(Number.MAX_SAFE_INTEGER);
export const validSummaryReportScope=(v:unknown):v is SummaryReportScope=>plain(v)&&exact(v,['storeId','connectionId','from','to','currency'])&&validMappingScope({storeId:v.storeId,connectionId:v.connectionId})&&xeroDay(v.from)&&xeroDay(v.to)&&v.from<=v.to&&typeof v.currency==='string'&&/^[A-Z]{3}$/.test(v.currency);
/** Pure reader of already-saved, exact-period account evidence. Never captures, writes or allocates provider data. */
export function readSummaryPnlEvidence(scope:SummaryReportScope,history:unknown,evidence:unknown){
 const unavailable=(reason:string,state:'unavailable'|'review_required'='review_required')=>({storeId:scope.storeId,scope:{from:scope.from,to:scope.to,currency:scope.currency},state,reason,accounting:null,cash:null,shopifyComparison:'not_requested' as const});
 if(!validSummaryReportScope(scope))return unavailable('invalid_scope');
 if(evidence===null||evidence===undefined)return unavailable('account_level_evidence_unavailable','unavailable');
 const mappingScope={storeId:scope.storeId,connectionId:scope.connectionId},versions=parseSummaryHistory(history,mappingScope);
 if(!versions)return unavailable('mapping_history_review_required');
 const version=versions.filter(v=>v.effectiveFrom<=scope.from).at(-1);
 if(!version||versions.some(v=>v.effectiveFrom>scope.from&&v.effectiveFrom<=scope.to))return unavailable('mapping_period_review_required');
 if(!plain(evidence)||!exact(evidence,['storeId','connectionId','tenantId','from','to','currency','basis','signConvention','retrievedAt','closedPeriod','refreshState','mappingVersionId','directory','accounts','sourceTotals']))return unavailable('account_level_evidence_unavailable');
 const e=evidence;
 if(e.storeId!==scope.storeId||e.connectionId!==scope.connectionId||e.tenantId!==version.tenantId||e.from!==scope.from||e.to!==scope.to||e.currency!==scope.currency||e.basis!=='accrual_p_and_l'||e.signConvention!=='income_positive_expense_positive'||e.mappingVersionId!==version.mappingVersionId)return unavailable('source_scope_review_required');
 if(typeof e.retrievedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(e.retrievedAt)||!Number.isFinite(Date.parse(e.retrievedAt))||new Date(e.retrievedAt).toISOString().slice(0,19)!==e.retrievedAt.slice(0,19)||typeof e.closedPeriod!=='boolean'||!['succeeded','failed'].includes(String(e.refreshState))||(e.refreshState==='failed'&&!e.closedPeriod))return unavailable('source_refresh_review_required');
 const directory=parseSummaryDirectory(e.directory,mappingScope);
 if(!directory||directory.tenantId!==version.tenantId||directory.revision!==version.mapping.directoryRevision||!summaryMappingAdapter.readiness({accounts:directory.accounts,mapping:version.mapping}).available)return unavailable('account_mapping_review_required');
 if(!Array.isArray(e.accounts)||e.accounts.length>5000||!plain(e.sourceTotals)||!exact(e.sourceTotals,['revenueMinor','netProfitMinor'])||!minor(e.sourceTotals.revenueMinor)||!minor(e.sourceTotals.netProfitMinor))return unavailable('source_reconciliation_review_required');
 const values=new Map<string,number>();const required=new Set(version.mapping.summary.lines.flatMap(l=>[...l.accountIds]));
 for(const row of e.accounts){if(!plain(row)||!exact(row,['accountId','amountMinor'])||typeof row.accountId!=='string'||!required.has(row.accountId)||values.has(row.accountId)||!minor(row.amountMinor))return unavailable('account_evidence_review_required');values.set(row.accountId,Number(row.amountMinor));}
 if(values.size!==required.size)return unavailable('account_evidence_incomplete');
 const leaves=Object.fromEntries(version.mapping.summary.lines.map(l=>[l.line,Number(l.accountIds.reduce((sum,id)=>sum+BigInt(values.get(id)!),0n))])) as Record<SummaryPnlLeafLine,number>;
 if(!SUMMARY_PNL_LEAF_LINES.every(l=>Number.isSafeInteger(leaves[l])))return unavailable('amount_range_review_required');
 const derived=deriveSummaryPnl(leaves);if(!derived||!Object.values(derived).every(Number.isSafeInteger))return unavailable('amount_range_review_required');
 if(BigInt(leaves.total_revenue)!==BigInt(e.sourceTotals.revenueMinor)||BigInt(derived.profit_after_tax)!==BigInt(e.sourceTotals.netProfitMinor))return unavailable('source_reconciliation_mismatch');
 return {storeId:scope.storeId,scope:{from:scope.from,to:scope.to,currency:scope.currency},state:e.refreshState==='failed'?'stale':'available',reason:e.refreshState==='failed'?'source_refresh_failed':null,accounting:{basis:'accrual_p_and_l',currency:scope.currency,asOf:scope.to,retrievedAt:e.retrievedAt,mappingVersionId:version.mappingVersionId,closedPeriod:e.closedPeriod,allocation:'none_exact_source_period',leaves:Object.fromEntries(Object.entries(leaves).map(([k,v])=>[k,String(v)])),derived:Object.fromEntries(Object.entries(derived).map(([k,v])=>[k,String(v)])),reconciliation:'matched_source_totals'},cash:null,shopifyComparison:'not_requested' as const};
}
