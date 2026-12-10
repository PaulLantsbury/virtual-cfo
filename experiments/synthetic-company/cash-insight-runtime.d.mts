import type {CashModelOptions} from './cash-insight-model.mjs';
import type {CashInsightReportingService} from './cash-insight-reporting.mjs';
export function attachCashInsightReader<T extends object>(runtime:T,database:unknown,auth:unknown,options?:{modelOptions?:CashModelOptions|null;enabled?:boolean;expiresAt?:string|null;historyEnabled?:boolean;supplementalEnabled?:boolean;preparedReporting?:boolean}):T&{cashInsightService?:CashInsightReportingService};
