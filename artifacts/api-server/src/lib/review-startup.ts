import pg from 'pg';
import {validateCashPayload,validateAcquisitionPayload} from '../../../../experiments/synthetic-company/supplemental-validators.mjs';
import {createClient} from '@supabase/supabase-js';
import {initialiseHistoryReportingRuntime} from '../../../../experiments/synthetic-company/history-runtime.mjs';
/** Explicit opt-in; only dedicated server variables are accepted. No live defaults. */
export async function startReviewRuntime(env:NodeJS.ProcessEnv){
 if(env.NIGHT_SCOUT_REVIEW_ENABLED!=='true')return undefined;
 return initialiseHistoryReportingRuntime({
  projectRef:env.NIGHT_SCOUT_REVIEW_PROJECT_REF??'',
  authUrl:env.NIGHT_SCOUT_REVIEW_AUTH_URL??'',
  publishableKey:env.NIGHT_SCOUT_REVIEW_PUBLIC_KEY??'',
  databaseUrl:env.NIGHT_SCOUT_REVIEW_DATABASE_URL??'',
 },{createPool:options=>new pg.Pool(options),createAuthClient:(url,key,options)=>createClient(url,key,options)},{enabled:env.NIGHT_SCOUT_HISTORY_ENABLED==='true',supplementalEnabled:env.NIGHT_SCOUT_SUPPLEMENTAL_ENABLED==='true',observedSupplementEnabled:env.NIGHT_SCOUT_OBSERVED_SUPPLEMENT_ENABLED==='true',preparedReporting:env.NIGHT_SCOUT_PREPARED_REPORTING_ENABLED==='true',cashModelOptions:env.NIGHT_SCOUT_CASH_MODEL_ENABLED==='true'?{enabled:true,rejectedDiagnosticEnabled:env.NIGHT_SCOUT_CASH_REJECTED_DIAGNOSTIC_ENABLED==='true',model:env.NIGHT_SCOUT_CASH_MODEL,promptVersion:env.NIGHT_SCOUT_CASH_PROMPT_VERSION,maxOutputTokens:Number(env.NIGHT_SCOUT_CASH_MAX_OUTPUT_TOKENS),maxInputTokens:16000,deadlineMs:15000,inputRate:0.20,outputRate:1.20,budgetUsd:Number(env.NIGHT_SCOUT_CASH_MODEL_BUDGET_USD),onDiagnostic:(event:unknown)=>console.info('Private Cash generation diagnostic',event),getKey:()=>process.env.OPENAI_API_KEY}:null,cashInsightReviewEnabled:env.NIGHT_SCOUT_CASH_COMMENTARY_REVIEW_ENABLED==='true',cashInsightReviewExpiresAt:env.NIGHT_SCOUT_CASH_COMMENTARY_REVIEW_EXPIRES_AT??null,supplementalValidators:{cash:validateCashPayload,acquisition:validateAcquisitionPayload}});
}
