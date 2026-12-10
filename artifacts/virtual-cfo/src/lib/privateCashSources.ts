import {historyAvailableMonths,HISTORY_EDITION} from './v11/history-supported.ts';
import {resolveHistoryMonthVersion} from './reportingMonth.ts';
import {composeHistoryMonth} from './v11/history-composition.ts';
import {privateCashSourceBinding} from './privateCashCommentary.ts';
export async function readPrivateCashSources(storeId:string,read:(path:string,query:Record<string,string>,signal:AbortSignal)=>Promise<unknown>,signal:AbortSignal){
 if(storeId!=='d7500000-0000-4000-8000-000000000009')throw Error('Unsupported review company');
 const base:{storeId:string;currency:'GBP';edition:typeof HISTORY_EDITION}={storeId,currency:'GBP',edition:HISTORY_EDITION},raw=await read('/api/history-reporting/months',base,signal);signal.throwIfAborted();
 const months=historyAvailableMonths(raw,{...base,timezone:'Europe/London',anchor:'2024-11-01'});
 const pairs=await Promise.all(['09','10'].map(async month=>{
  const from=`2026-${month}-01`,to=`2026-${month}-${month==='09'?'30':'31'}`,versionId=resolveHistoryMonthVersion(months.find(m=>m.from===from&&m.to===to)).versionId;
  if(!versionId)throw Error('Monthly source unavailable');
  const query={...base,from,to,versionId},[financial,cash]=await Promise.all([read('/api/history-reporting',query,signal),read('/api/supplemental-reporting',{...query,kind:'cash'},signal)]);signal.throwIfAborted();
  return {month:composeHistoryMonth(financial,{...base,timezone:'Europe/London',anchor:'2024-11-01',versionId,period:{from,to}}),cash};
 }));
 signal.throwIfAborted();const sources=privateCashSourceBinding(pairs[1].month,pairs[1].cash,pairs[0].month,pairs[0].cash);
 if(!sources)throw Error('Monthly source mismatch');return sources;
}
