import {validateSummaryPnlMapping} from './xero-summary-pnl-mapping.ts';
import type {SummaryView,DirectoryAccount} from './xero-summary-mapping-adapter.ts';
import type {MappingDirectory,MappingScope} from './xero-summary-mapping-adapter.ts';
export const mappingUuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=256;
const revision=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const instant=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,19)===v.slice(0,19);
export const validMappingScope=(v:unknown):v is MappingScope=>plain(v)&&exact(v,['storeId','connectionId'])&&mappingUuid(v.storeId)&&mappingUuid(v.connectionId);
export function parseSummaryDirectory(v:unknown,scope:MappingScope):MappingDirectory|null{
 if(!validMappingScope(scope)||!plain(v)||!exact(v,['storeId','connectionId','tenantId','retrievedAt','revision','previousVersionId','accounts'])||v.storeId!==scope.storeId||v.connectionId!==scope.connectionId||!text(v.tenantId)||!instant(v.retrievedAt)||!revision(v.revision)||!(v.previousVersionId===null||mappingUuid(v.previousVersionId))||!Array.isArray(v.accounts)||v.accounts.length>5000)return null;
 const ids=new Set<string>();const accounts:DirectoryAccount[]=[];
 for(const a of v.accounts){if(!plain(a)||!exact(a,'code' in a?['id','code','name','type','status']:['id','name','type','status'])||!text(a.id)||!text(a.name)||!text(a.type)||!text(a.status)||('code' in a&&(typeof a.code!=='string'||a.code.length>256))||ids.has(a.id))return null;ids.add(a.id);accounts.push(Object.freeze({...a}) as DirectoryAccount);}
 return Object.freeze({...v,accounts:Object.freeze(accounts)}) as MappingDirectory;
}
export function parseSummaryView(v:unknown,scope:MappingScope):SummaryView|null{
 if(!validMappingScope(scope)||!plain(v)||!exact(v,['storeId','connectionId','tenantId','mappingVersionId','effectiveFrom','confirmedAt','mapping','readiness','shopifyComparison'])||v.storeId!==scope.storeId||v.connectionId!==scope.connectionId||!text(v.tenantId)||!mappingUuid(v.mappingVersionId)||!instant(v.confirmedAt)||v.shopifyComparison!=='not_requested'||!plain(v.mapping)||!exact(v.mapping,['summary','directoryRevision','previousVersionId'])||!revision(v.mapping.directoryRevision)||!(v.mapping.previousVersionId===null||mappingUuid(v.mapping.previousVersionId))||!plain(v.readiness)||!exact(v.readiness,['available','reason']))return null;
 const summary=validateSummaryPnlMapping(v.mapping.summary);if(!summary||summary.effectiveFrom!==v.effectiveFrom)return null;
 const r=v.readiness;if(r.available===true?r.reason!==null:r.available!==false||!['account_directory_unavailable','account_directory_changed','account_mapping_incomplete','mapped_account_missing','mapped_account_inactive','mapped_account_wrong_type'].includes(String(r.reason)))return null;
 return Object.freeze({...v,mapping:Object.freeze({...v.mapping,summary}),readiness:Object.freeze({...r})}) as SummaryView;
}
export function parseSummaryHistory(v:unknown,scope:MappingScope):readonly SummaryView[]|null{
 if(!Array.isArray(v)||v.length>500)return null;const out:SummaryView[]=[];const ids=new Set<string>();
 for(const item of v){const parsed=parseSummaryView(item,scope),prior=out.at(-1);if(!parsed||ids.has(parsed.mappingVersionId)||(prior&&(parsed.effectiveFrom<=prior.effectiveFrom||parsed.tenantId!==prior.tenantId))||parsed.mapping.previousVersionId!==(prior?.mappingVersionId??null))return null;ids.add(parsed.mappingVersionId);out.push(parsed);}
 return Object.freeze(out);
}
