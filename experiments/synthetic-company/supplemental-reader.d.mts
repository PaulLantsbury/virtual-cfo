import type {HistoryScope,HistoryVersionSelection} from './history-reader.mjs';
export type SupplementalKind='cash'|'acquisition';
export type SupplementalScope=HistoryScope&{currency:'GBP';timezone:'Europe/London'};
export type SupplementalEnvelope={contract:'reviewed-supplement-v1';kind:SupplementalKind;scope:SupplementalScope;financialVersionId:string;salesRevision:string;costRevision:string;sourceBasis:'synthetic-local';observedAt:string;payload:Record<string,unknown>};
export type SupplementalResult=({state:'supported';snapshotId:string}&SupplementalEnvelope)|{state:'unavailable';contract:'reviewed-supplement-v1';reason:string};
export type PlanSupplementMonth={from:string;to:string;versionId:string};
export type PlanSupplementResult={contract:'reviewed-plan-supplements-v1';scope:{storeId:string;currency:'GBP'};edition:string;months:{selection:PlanSupplementMonth;result:SupplementalResult}[]};
export interface SupplementalReadService {readObserved?(scope:HistoryScope,authorization:string):Promise<any>;read(scope:HistoryScope,authorization:string,selection:HistoryVersionSelection,kind:SupplementalKind):Promise<SupplementalResult>;readPlan(scope:{storeId:string;currency:'GBP'},authorization:string,months:PlanSupplementMonth[]):Promise<PlanSupplementResult>}
export function validPlanSupplementMonths(scope:unknown,months:unknown):boolean;
export function supplementalDigest(body:unknown):string;
export function createSupplementalService(database:any,auth:any,options?:{now?:()=>Date;preparedReporting?:boolean;validators?:Partial<Record<SupplementalKind,(payload:any,financial:any)=>boolean>>;readHistory?:(tx:any,scope:HistoryScope,options:any)=>Promise<any>}):SupplementalReadService;
