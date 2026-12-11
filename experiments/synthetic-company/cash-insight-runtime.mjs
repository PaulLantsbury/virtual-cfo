import {createCashInsightModel} from './cash-insight-model.mjs';
import {createCashInsightReportingService} from './cash-insight-reporting.mjs';
/** Optional composition only. The existing reporting runtime owns connections.
 * Disabled returns the original object without accessing any dependency. */
export function attachCashInsightReader(runtime,database,auth,{modelOptions=null,enabled=false,expiresAt=null,historyEnabled=false,supplementalEnabled=false,preparedReporting=false}={}){
 if(enabled!==true)return runtime;
 if(historyEnabled!==true||supplementalEnabled!==true)throw Error('Reviewed financial and supplemental reporting are required for Cash commentary review');
 if(typeof database?.transaction!=='function'||typeof auth?.auth?.getUser!=='function')throw Error('Verified server reporting dependencies required');
 return {...runtime,cashInsightService:createCashInsightReportingService(database,auth,{enabled:true,expiresAt,preparedReporting,rejectedDiagnosticEnabled:modelOptions?.rejectedDiagnosticEnabled===true,model:modelOptions?createCashInsightModel(modelOptions):null})};
}
