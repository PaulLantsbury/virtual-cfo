// Fictional loopback responses only; mirrors the bounded three-month API contract.
import {HISTORY_EDITION} from '../src/lib/v11/history-supported.ts';
export function planBrowserEnvelope(url,items,makeResult){
 const selection=JSON.parse(url.searchParams.get('months')??'[]');
 if(selection.length!==3)throw Error('Plan fixture requires exactly three months');
 return {contract:'reviewed-plan-supplements-v1',scope:{storeId:url.searchParams.get('storeId'),currency:url.searchParams.get('currency')},edition:HISTORY_EDITION,months:selection.map(month=>({selection:month,result:makeResult(items.find(item=>item.month.selection.period.from===month.from&&item.month.selection.period.to===month.to&&item.month.selection.versionId===month.versionId),month)}))};
}
export function acquisitionBrowserResult(item,legacy=false){
 if(!item)return {state:'unavailable'};
 const payload=structuredClone(item.acquisition);if(legacy)delete payload.customerActivity;
 return {contract:'reviewed-supplement-v1',state:'supported',kind:'acquisition',sourceBasis:'synthetic-local',snapshotId:'90000000-0000-4000-8000-000000000001',financialVersionId:item.month.selection.versionId,salesRevision:item.response.salesRevision,costRevision:item.response.costRevision,scope:payload.scope,observedAt:'2026-11-20T12:00:00Z',payload};
}
