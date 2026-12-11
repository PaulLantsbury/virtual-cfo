import {parseXeroAccountDirectory} from './account-discovery.mjs';
const fail=()=>{throw Error('Complete Xero directory review required');};
const pnl=new Set(['REVENUE','SALES','DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN']);
/** Pure projection for the existing bounded, unfiltered Accounts GET after full body EOF.
 * Completeness still requires an independently reviewed transport/capture receipt.
 * This does not fetch, persist, renew credentials, or authorize an append.
 */
export function parseSummaryDirectoryCapture(payload){
 if(!payload||typeof payload!=='object'||!Array.isArray(payload.Accounts)||payload.Accounts.length<1||payload.Accounts.length>1000)fail();
 // Refuse potentially paginated/partial payloads rather than claiming full coverage.
 if(['pagination','Pagination','nextToken','NextToken','nextPage','NextPage'].some(k=>Object.hasOwn(payload,k)))fail();
 const base=parseXeroAccountDirectory(payload);
 const accounts=base.map((a,i)=>{
  const raw=payload.Accounts[i];
  if(!['ACTIVE','ARCHIVED'].includes(a.status)||a.type.length>64)fail();
  const code=raw.Code==null||raw.Code===''?null:typeof raw.Code==='string'&&raw.Code.trim()&&raw.Code.length<=256?raw.Code.trim():fail();
  if(a.status==='ACTIVE'&&pnl.has(a.type)&&code===null)fail();
  return Object.freeze({...a,code});
 }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return Object.freeze(accounts);
}
