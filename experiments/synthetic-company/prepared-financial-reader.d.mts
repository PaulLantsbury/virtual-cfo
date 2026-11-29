import type {HistoryScope,HistoryVersionSelection} from './history-reader.mjs';
/** Server-only transaction seam: membership + repeatable-read must already be established. */
export function readPreparedFinancialMonthInTransaction(tx:any,scope:HistoryScope,options?:{selection?:HistoryVersionSelection;now?:()=>Date;capturePreparedSources?:(record:any)=>void}):Promise<any>;
export const PREPARED_MONTH_READ_SQL:string;

export function readPreparedHistoryAnalysisInTransaction(tx:any,scope:HistoryScope,options?:{selection?:HistoryVersionSelection;now?:()=>Date}):Promise<any>;
