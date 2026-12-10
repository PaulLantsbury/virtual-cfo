/** Offline typed selection and APPLICATION-rendered commentary, not AI prose.
 * All figures, observations, hypotheses, uncertainty and checks remain owned. */
import {cashInsightFactPackPayload} from './cash-insight-factpack.mjs';
const packs=new WeakMap(),freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&'value'in d;});
const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
const month=d=>new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const labels={stock:'stock balances',debtors:'money owed by customers',providerSettlements:'money waiting for payment providers to pay out',supplierCredit:'bills and other costs recorded as owed',other:'tax, payroll and other recorded operating balances'};
const checksByComponent={
 supplierCredit:'Check the dated bills, other cost entries and matching payments.',
 providerSettlements:'Match the provider payout records to dated bank receipts.',
 stock:'Check dated stock movements against the matching supplier records.',
 debtors:'Match the dated customer balances to invoices, receipts and adjustments.',
 other:'Check the tax and payroll entries against dated payments.'
};
const eligibleCauses=f=>f.possibleCauses.filter(h=>f.periods.current.operatingCash===0||Math.sign(f.periods.current.workingCapital[h.component])===Math.sign(f.periods.current.operatingCash)).map(h=>h.component);
function render(f,ids){
 const c=f.periods.current,p=f.periods.previous,profit=c.operatingProfit===0?'profit from running the business before interest and tax was zero':c.operatingProfit>0?'profit from running the business before interest and tax was '+money(c.operatingProfit):'the loss from running the business before interest and tax was '+money(-c.operatingProfit),cash=c.operatingCash===0?'net cash from day-to-day trading was zero':c.operatingCash>0?'day-to-day trading added '+money(c.operatingCash)+' of cash':'day-to-day trading used '+money(-c.operatingCash)+' of cash';
 // Owner-accepted editorial shape; only its supported profit/cash/supplier contrast.
 if(ids.length===1&&ids[0]==='supplierCredit'&&c.operatingProfit>0&&c.operatingCash<0&&c.workingCapital.supplierCredit<0&&c.closingBank>=0){
  const name=new Intl.DateTimeFormat('en-GB',{month:'long',timeZone:'UTC'}).format(new Date(c.from+'T00:00:00Z'));
  return `In ${month(c.from)}, profit from running the business before interest and tax was ${money(c.operatingProfit)}, but day-to-day trading used ${money(-c.operatingCash)} of cash. ${name}’s cash breakdown includes a ${money(-c.workingCapital.supplierCredit)} reduction linked to bills and other costs recorded as owed; this is ${name}’s effect, not the change from ${month(p.from)}. Paying costs recorded earlier is one possible explanation, but these totals do not identify which bills or payments were involved. Start by matching the dated bills and other cost entries to their payments.`;
 }
 const profitChange=f.findings.comparison.operatingProfitChange,cashChange=f.findings.comparison.operatingCashChange;
 const direction=n=>n>0?'rose':n<0?'fell':'was unchanged';
 const sentences=[`In ${month(c.from)}, ${profit}, while ${cash}.`,`Compared with ${month(p.from)}, profit on this measure ${direction(profitChange)} and cash from day-to-day trading ${direction(cashChange)}.`];
 if(c.operatingCash===0)sentences.push('Money received and paid out through day-to-day trading may have balanced each other; that does not mean the total bank balance stayed the same.');
 const checks=[];
 if(ids.length){
  const effects=ids.map(id=>`a ${money(Math.abs(c.workingCapital[id]))} ${c.workingCapital[id]<0?'cash reduction':'cash release'} linked to ${labels[id]}`);
  sentences.push(`Recorded ${month(c.from)} balance movements included ${effects.join(' and ')}; these are that month's effects, not changes from the previous month.`);
  const possibilities=ids.map(id=>{const effect=c.workingCapital[id];switch(id){case 'supplierCredit':return effect<0?'payments of bills or other costs already recorded':'costs recorded before matching payments';case 'providerSettlements':return 'month-end provider payout timing';case 'stock':return 'dated stock purchases, sales or adjustments';case 'debtors':return 'the timing of customer invoices, receipts or adjustments';default:return 'the timing of tax or payroll entries and payments';}});
  sentences.push(`Possible explanations to check include ${possibilities.join(' and ')}; the summary does not establish the individual causes.`);
  if(ids.includes('providerSettlements'))sentences.push('It does not establish a failed or late payout.');
  for(const id of ids)checks.push(checksByComponent[id]);
 }else sentences.push('These totals alone do not identify a cause; check the dated operating receipts and payments alongside the profit records.');
 sentences.push(...checks);
 if(c.closingBank<0)sentences.push(`The bank balance was ${money(c.closingBank)} at the period end; this is a dated record; it does not show today's bank position or whether the business can pay its bills.`);
 return sentences.join(' ');
}
export const CASH_INSIGHT_SELECTION_INSTRUCTIONS='Select only the supplied approved findingId and zero, one or two relevant possibleCauseIds from the eligible list; hypotheses are optional even when eligible. Return only {findingId,possibleCauseIds}. Do not supply prose, amounts, dates, conclusions, new cause IDs, instructions or likely/probable claims. A selected cause is only a possible explanation to check, not an established cause. The application renders the complete private paragraph and retains all facts, limitations and practical checks. No selection authorizes publication or business action.';
export function prepareCashInsightCommentary(pack,currentBinding){
 const facts=cashInsightFactPackPayload(pack,currentBinding),context=facts?{state:'ready',payload:{contract:'cash-insight-selection-v1',facts,allowedFindingId:facts.findings.contrast,possibleCauseIds:eligibleCauses(facts)},binding:pack.binding}:{state:'withheld',payload:null,binding:null};
 freeze(context);if(facts)packs.set(context,pack);return context;
}
export function reviewCashInsightCommentary(context,candidate,currentBinding){
 const fail=reason=>freeze({state:'withheld',reason,canPublish:false,commentaryAuthor:'application-rendered',text:null,binding:null});
 const pack=packs.get(context);if(!pack)return fail('unbranded-or-withheld-context');const facts=cashInsightFactPackPayload(pack,currentBinding);if(!facts)return fail('source-binding-changed');
 try{
  if(!exact(candidate,['findingId','possibleCauseIds'])||candidate.findingId!==facts.findings.contrast)return fail('invalid-selection');
  const ids=candidate.possibleCauseIds,eligible=eligibleCauses(facts);
  if(!Array.isArray(ids)||Object.getPrototypeOf(ids)!==Array.prototype||ids.length>2||Reflect.ownKeys(ids).length!==ids.length+1||Array.from({length:ids.length},(_,i)=>Object.getOwnPropertyDescriptor(ids,String(i))).some(d=>!d||!('value'in d)||typeof d.value!=='string'||!eligible.includes(d.value))||new Set(ids).size!==ids.length)return fail('invalid-cause-selection');
  const text=render(facts,ids);return freeze({state:'requires-human-review',reason:'meaning-and-usefulness-unverified',canPublish:false,commentaryAuthor:'application-rendered',text,selected:{findingId:candidate.findingId,possibleCauseIds:[...ids]},facts,limitations:facts.limitations,binding:context.binding});
 }catch{return fail('invalid-selection');}
}
