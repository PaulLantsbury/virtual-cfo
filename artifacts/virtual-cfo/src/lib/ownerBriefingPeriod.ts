/** Calendar dates from matched reporting scopes, never inferred from today's date. */
export type OwnerPeriod={from:string;to:string};
export type OwnerPeriodContext={period?:OwnerPeriod|null;comparisonPeriod?:OwnerPeriod|null;baselinePeriod?:OwnerPeriod|null;comparisonBasis?:'average'|'observed'};
const parse=(s:unknown)=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?d:null;};
const name=(d:Date)=>d.toLocaleDateString('en-GB',{month:'long',timeZone:'UTC'});
const full=(d:Date)=>`${d.getUTCDate()} ${name(d)} ${d.getUTCFullYear()}`;
const monthEnd=(d:Date)=>d.getUTCDate()===new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
export function ownerPeriodLabel(scope?:OwnerPeriod|null):string|null{
 const a=parse(scope?.from),b=parse(scope?.to);if(!a||!b||+a>+b)return null;
 const ay=a.getUTCFullYear(),by=b.getUTCFullYear(),am=a.getUTCMonth(),bm=b.getUTCMonth();
 if(a.getUTCDate()===1&&monthEnd(b))return ay===by?am===bm?`${name(a)} ${ay}`:`${name(a)} to ${name(b)} ${ay}`:`${name(a)} ${ay} to ${name(b)} ${by}`;
 if(+a===+b)return full(a);
 return ay===by?am===bm?`${a.getUTCDate()} to ${full(b)}`:`${a.getUTCDate()} ${name(a)} to ${full(b)}`:`${full(a)} to ${full(b)}`;
}
export function ownerPeriodOpening(scope?:OwnerPeriod|null):string{
 const label=ownerPeriodLabel(scope),a=parse(scope?.from),b=parse(scope?.to);
 if(!label||!a||!b)return 'The report dates are not available.';
 return +a===+b?`On ${label}`:a.getUTCDate()===1&&monthEnd(b)&&a.getUTCMonth()===b.getUTCMonth()&&a.getUTCFullYear()===b.getUTCFullYear()?`In ${label}`:`From ${label}`;
}
export function dateOwnerBriefing(text:string,context:OwnerPeriodContext,plan=false):string{
 const sample=text.startsWith('Fictional example: '),raw=sample?text.slice(19):text;
 const label=ownerPeriodLabel(context.period),compared=ownerPeriodLabel(context.comparisonPeriod),comparison=compared?(context.comparisonBasis==='average'?'the average over '+compared+', scaled to cover '+(ownerPeriodLabel(context.period)??'the current dates'):compared):null,baseline=ownerPeriodLabel(context.baselinePeriod);
 if(!label||(plan&&!baseline))return (sample?'Fictional example: ':'')+(plan?'The future plan dates or starting-record dates could not be checked, so the plan figures are not shown. Check those dates and records first.':'The report dates could not be checked, so these figures are not shown. Choose dates with matching records.');
 let copy=raw.replace(/^For the whole selected period, /,'').replaceAll('the selected comparison',comparison??'the other report (dates not available)').replaceAll('for the selected period',label?`for ${label}`:'for these records').replaceAll('this period',label??'these records').replaceAll('the selected period end','an unverified date');
 if(plan){const future=label?`This what-if plan covers ${label}. `:'The future plan dates are not available. ';return future+(baseline?`Its starting records cover ${baseline}. `:'')+copy;}
 const opening=ownerPeriodOpening(context.period);
 const dated=label?`${opening}, ${(/^[A-Z]{2}/.test(copy)?copy:copy.charAt(0).toLowerCase()+copy.slice(1))}`:`${opening} ${copy}`;
 return (sample?'Fictional example: ':'')+dated;
}

/** Scenario row 'until' is exclusive; commentary uses the last included day. */
export function ownerPeriodUntil(from:string,until:string):OwnerPeriod|null{const a=parse(from),b=parse(until);if(!a||!b||+b<=+a)return null;return {from,to:new Date(+b-86400000).toISOString().slice(0,10)};}
