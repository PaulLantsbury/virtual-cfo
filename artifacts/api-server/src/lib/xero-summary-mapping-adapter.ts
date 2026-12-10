import {validateSummaryPnlMapping, type SummaryPnlMapping} from './xero-summary-pnl-mapping.ts';
export type DirectoryAccount=Readonly<{id:string;code?:string;name:string;type:string;status:string}>;
export type SummarySelection=Readonly<{summary:SummaryPnlMapping;directoryRevision:string;previousVersionId:string|null}>;
export type SummaryCommand={storeId:string;connectionId:string;effectiveFrom:string;mapping:SummarySelection};
export type SummaryView=Readonly<{storeId:string;connectionId:string;tenantId:string;mappingVersionId:string;effectiveFrom:string;confirmedAt:string;mapping:SummarySelection;readiness:Readonly<{available:boolean;reason:string|null}>;shopifyComparison:'not_requested'}>;
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).sort().join(',')===keys.sort().join(',');
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const pnlAccount=(a:DirectoryAccount)=>['REVENUE','SALES','DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN'].includes(a.type);
export const summaryAccountCompatible=(a:DirectoryAccount,line:string)=>a.status==='ACTIVE'&&(line==='total_revenue'?['REVENUE','SALES'].includes(a.type):['DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN'].includes(a.type));
export const summaryMappingAdapter={
 validCommand(value:unknown){
  if(!plain(value)||!exact(value,['storeId','connectionId','effectiveFrom','mapping'])||!uuid(value.storeId)||!uuid(value.connectionId)||!plain(value.mapping))return false;
  const m=value.mapping;
  return exact(m,['summary','directoryRevision','previousVersionId'])&&typeof m.directoryRevision==='string'&&m.directoryRevision.length>0&&(m.previousVersionId===null||uuid(m.previousVersionId))&&!!validateSummaryPnlMapping(m.summary)&&plain(m.summary)&&m.summary.effectiveFrom===value.effectiveFrom;
 },
 reviewMatches(command:SummaryCommand,_directory:unknown,revision:string,prior?:{id:string}){return command.mapping.directoryRevision===revision&&command.mapping.previousVersionId===(prior?.id??null);},
 readiness({accounts,mapping}:{accounts:readonly DirectoryAccount[];mapping:SummarySelection}){
  const summary=validateSummaryPnlMapping(mapping.summary);const fail=(reason:string)=>({available:false,reason});if(!summary)return fail('account_mapping_incomplete');
  const included=new Set<string>();
  for(const line of summary.lines)for(const id of line.accountIds){const a=accounts.find(a=>a.id===id);if(!a)return fail('mapped_account_missing');if(a.status!=='ACTIVE')return fail('mapped_account_inactive');if(!summaryAccountCompatible(a,line.line))return fail('mapped_account_wrong_type');included.add(id);}
  if(accounts.some(a=>a.status==='ACTIVE'&&pnlAccount(a)&&!included.has(a.id)))return fail('account_mapping_incomplete');
  return {available:true,reason:null};
 },
 freeze(mapping:SummarySelection):SummarySelection{return Object.freeze({...mapping,summary:validateSummaryPnlMapping(mapping.summary)!});},
 view(version:{id:string;storeId:string;connectionId:string;tenantId:string;effectiveFrom:string;confirmedAt:string;mapping:SummarySelection},readiness:{available:boolean;reason:string|null}):SummaryView{
  return Object.freeze({storeId:version.storeId,connectionId:version.connectionId,tenantId:version.tenantId,mappingVersionId:version.id,effectiveFrom:version.effectiveFrom,confirmedAt:version.confirmedAt,mapping:version.mapping,readiness:Object.freeze({...readiness}),shopifyComparison:'not_requested'});
 }
};

export type MappingScope={storeId:string;connectionId:string};
export type MappingDirectory=Readonly<MappingScope&{tenantId:string;retrievedAt:string;revision:string;previousVersionId:string|null;accounts:readonly DirectoryAccount[]}>;
