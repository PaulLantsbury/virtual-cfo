import {attachCashInsightReader} from './cash-insight-runtime.mjs';
import {createObservedSupplementService} from './observed-supplement-reader.mjs';
import {OBSERVED_SUPPLEMENT_REVIEW} from './observed-supplement-review.mjs';
/** Generic optional composition. Connection policy remains in the unchanged existing runtime. */
import {initialiseReviewRuntime,reviewDatabase} from '../shopify/review-runtime.mjs';
import {createHistoryService} from './history-reader.mjs';
import {createSupplementalService} from './supplemental-reader.mjs';
export function attachHistoryReader(runtime,database,auth,{enabled=false,preparedReporting=false,createReader=createHistoryService}={}){
 if(preparedReporting&&!enabled)throw Error('Reviewed financial history is required for prepared reporting');
 if(!enabled)return runtime;
 if(typeof database?.transaction!=='function'||typeof auth?.auth?.getUser!=='function')throw Error('Verified server reporting dependencies required');
 return {...runtime,historyService:createReader(database,auth,{preparedReporting})};
}
export async function initialiseHistoryReportingRuntime(config,factories,{enabled=false,supplementalEnabled=false,observedSupplementEnabled=false,preparedReporting=false,cashModelOptions=null,cashInsightReviewEnabled=false,cashInsightReviewExpiresAt=null,supplementalValidators={}}={}){
 if(preparedReporting&&!enabled)throw Error('Reviewed financial history is required for prepared reporting');
 if(observedSupplementEnabled&&(!enabled||!supplementalEnabled))throw Error('Reviewed supplemental reporting is required for observed reporting');
 if(cashInsightReviewEnabled&&(!enabled||!supplementalEnabled))throw Error('Reviewed financial and supplemental reporting are required for Cash commentary review');
 if(supplementalEnabled&&!enabled)throw Error('Reviewed financial history is required for supplemental reporting');
 if(!enabled)return initialiseReviewRuntime(config,factories);
 let database,auth;
 const runtime=await initialiseReviewRuntime(config,{...factories,
  createPool:options=>{const pool=factories.createPool(options);database=reviewDatabase(pool);return pool;},
  createAuthClient:(...args)=>{auth=factories.createAuthClient(...args);return auth;}
 });
 try{const linked=attachHistoryReader(runtime,database,auth,{enabled:true,preparedReporting});if(!supplementalEnabled)return linked;const service=createSupplementalService(database,auth,{validators:supplementalValidators,preparedReporting});const withSupplement={...linked,supplementalService:observedSupplementEnabled?{...service,readObserved:createObservedSupplementService(database,auth,OBSERVED_SUPPLEMENT_REVIEW,{dailyAdmission:true}).read}:service};return attachCashInsightReader(withSupplement,database,auth,{modelOptions:cashModelOptions,enabled:cashInsightReviewEnabled,expiresAt:cashInsightReviewExpiresAt,historyEnabled:enabled,supplementalEnabled,preparedReporting});}
 catch(error){await runtime.close();throw error;}
}
