/** Source labels only; no figures or evidence are created here. */
export type CashStatusRow='Bank cash'|'Operating cash generated'|'Cash generated less profit'|'Cash resilience';
export function cashSourceStatus(row:CashStatusRow,{matchedCash,matchedMonths,observed,loadingWindow}:{matchedCash:boolean;matchedMonths:number;observed:{from:string;to:string}|null;loadingWindow:boolean}):string|null{
 if(matchedCash&&(row!=='Cash resilience'||matchedMonths===3))return 'Reviewed synthetic cash source · see reconciled figures above';
 if(observed&&(row==='Bank cash'||row==='Operating cash generated'))return `Dated synthetic observation · ${observed.from}–${observed.to} · see figures above`;
 if(row==='Cash resilience'&&loadingWindow)return 'Loading…';
 return null;
}
