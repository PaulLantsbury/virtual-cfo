export type CashInsightSources=Readonly<{current:Readonly<{financialVersionId:string;cashSnapshotId:string}>;previous:Readonly<{financialVersionId:string;cashSnapshotId:string}>}>;
export type CashInsightScope={storeId:string;currency:string;from:string;to:string};
export type CashInsightResult={state:'unavailable';contract:'cash-insight-preview-v2';reason:string;canPublish:false}|{state:'supported';expiresAt:string;sources:CashInsightSources;contract:'cash-insight-preview-v2';scope:CashInsightScope&{timezone:'Europe/London'};verification:'member-authorised-current-selected-read-snapshot';checkedAt:string;availableCauseIds:string[];selectedCauseIds:string[];commentary:{text:string;status:'requires-human-review';canPublish:false;author:'application-rendered'}};
export interface CashInsightReportingService{read(scope:CashInsightScope,authorization:string,options?:{possibleCauseIds:string[]}):Promise<CashInsightResult>}
export function createCashInsightReportingService(db:any,supabase:any,options?:{enabled?:boolean;expiresAt?:string|null;preparedReporting?:boolean;now?:()=>Date;readFinancial?:(tx:any,scope:CashInsightScope,options:any)=>Promise<any>}):CashInsightReportingService;
export const CASH_INSIGHT_CURRENT_VERSION_SQL:string;
export const CASH_INSIGHT_ROW_SQL:string;
