import {summaryAccountCompatible,pnlAccount} from '../../../../experiments/xero/summary-mapping-adapter.ts';
import { SUMMARY_PNL_LEAF_LINES, validateSummaryPnlMapping, deriveSummaryPnl, type SummaryPnlLeafLine } from '../../../api-server/src/lib/xero-summary-pnl-mapping.ts';
export { SUMMARY_PNL_LEAF_LINES };
export const DEMO_SCOPE = 'night-scout-fictional-xero-mapping-v1';
export const DRAFT_KEY = `${DEMO_SCOPE}:directory-2026-12-04`;
export const LINE_LABELS: Record<SummaryPnlLeafLine, string> = { total_revenue:'Total revenue',cogs:'Cost of goods sold',fulfilment_costs:'Fulfilment & payment fees',performance_marketing:'Direct marketing',salaries:'Salaries & employment costs',other_overheads:'Other overheads',depreciation_amortisation:'Depreciation & amortisation',interest:'Interest',tax:'Corporation tax' };
export type DemoAccount = { id:string;code:string;name:string;type:string;status:string;pence?:number;suggestion?:SummaryPnlLeafLine;reason?:string };
export const DEMO_ACCOUNTS:readonly DemoAccount[] = [
 {id:'demo-sales',code:'200',name:'Sales',type:'REVENUE',status:'ACTIVE',pence:6000000,suggestion:'total_revenue',reason:'Revenue account'},
 {id:'demo-shipping',code:'210',name:'Shipping income',type:'REVENUE',status:'ACTIVE',pence:250000,suggestion:'total_revenue',reason:'Revenue account'},
 {id:'demo-stock',code:'310',name:'Product costs',type:'DIRECTCOSTS',status:'ACTIVE',pence:3125000,suggestion:'cogs',reason:'Direct product cost'},
 {id:'demo-warehouse',code:'320',name:'Outsourced fulfilment',type:'EXPENSE',status:'ACTIVE',pence:230000,suggestion:'fulfilment_costs',reason:'Fulfilment cost'},
 {id:'demo-bankfees',code:'404',name:'Bank fees',type:'EXPENSE',status:'ACTIVE',pence:70000,suggestion:'fulfilment_costs',reason:'Review whether these are payment-processing fees'},
 {id:'demo-ads',code:'420',name:'Advertising',type:'EXPENSE',status:'ACTIVE',pence:350000,suggestion:'performance_marketing',reason:'Advertising expense'},
 {id:'demo-payroll',code:'477',name:'Wages and salaries',type:'EXPENSE',status:'ACTIVE',pence:900000,suggestion:'salaries',reason:'Payroll expense'},
 {id:'demo-employment',code:'478',name:'Employer costs',type:'EXPENSE',status:'ACTIVE',pence:160000,suggestion:'salaries',reason:'Employment expense'},
 {id:'demo-software',code:'463',name:'IT software and consumables',type:'EXPENSE',status:'ACTIVE',pence:45000,suggestion:'other_overheads',reason:'Software is included in other overheads'},
 {id:'demo-office',code:'469',name:'Office and insurance',type:'EXPENSE',status:'ACTIVE',pence:130000,suggestion:'other_overheads',reason:'Operating overhead'},
 {id:'demo-depreciation',code:'416',name:'Depreciation',type:'EXPENSE',status:'ACTIVE',pence:20000,suggestion:'depreciation_amortisation',reason:'Depreciation expense'},
 {id:'demo-interest',code:'437',name:'Interest paid',type:'EXPENSE',status:'ACTIVE',pence:10000,suggestion:'interest',reason:'Finance cost'},
 {id:'demo-tax',code:'500',name:'Corporation tax',type:'EXPENSE',status:'ACTIVE',pence:200000,suggestion:'tax',reason:'Corporation tax expense'},
 {id:'demo-bank',code:'090',name:'Business bank account',type:'BANK',status:'ACTIVE',pence:0},
 {id:'demo-old',code:'421',name:'Old advertising account',type:'EXPENSE',status:'ARCHIVED',pence:0},
];
export type MappingDraft = { scope:string; effectiveFrom:string; assignments:Record<string,SummaryPnlLeafLine>; notApplicable:SummaryPnlLeafLine[] };
export function emptyDraft(scope:string=DEMO_SCOPE):MappingDraft { return {scope,effectiveFrom:'2026-12-01',assignments:{},notApplicable:[]}; }
const leaf = (x:unknown):x is SummaryPnlLeafLine => SUMMARY_PNL_LEAF_LINES.includes(x as SummaryPnlLeafLine);
export const canAssign=summaryAccountCompatible;
export function assignAccount(draft:MappingDraft,id:string,line:SummaryPnlLeafLine|null, accounts=DEMO_ACCOUNTS):MappingDraft {
 const account=accounts.find(a=>a.id===id); if(!account)throw Error('This account is not in the fictional directory.');
 if(line!==null&&(!leaf(line)||!canAssign(account,line)))throw Error('Choose an active account with a suitable account type.');
 const assignments={...draft.assignments};if(line===null)delete assignments[id];else assignments[id]=line;
 return {...draft,assignments,notApplicable:line===null?[...draft.notApplicable]:draft.notApplicable.filter(l=>l!==line)};
}
export function markNotApplicable(draft:MappingDraft,line:SummaryPnlLeafLine,checked:boolean):MappingDraft {
 if(!leaf(line))throw Error('Choose a mapped P&L category.');
 if(checked&&Object.values(draft.assignments).includes(line))throw Error('Remove the accounts from this category before marking it not applicable.');
 return {...draft,notApplicable:checked?[...new Set([...draft.notApplicable,line])]:draft.notApplicable.filter(l=>l!==line)};
}
export function restoreDraft(raw:string,scope:string=DEMO_SCOPE):MappingDraft|null {
 try {const v=JSON.parse(raw);if(!v||Array.isArray(v)||Object.keys(v).sort().join(',')!=='assignments,effectiveFrom,notApplicable,scope'||v.scope!==scope||typeof v.effectiveFrom!=='string'||!v.assignments||Array.isArray(v.assignments)||typeof v.assignments!=='object'||!Object.values(v.assignments).every(leaf)||!Array.isArray(v.notApplicable)||!v.notApplicable.every(leaf)||new Set(v.notApplicable).size!==v.notApplicable.length)return null;
 // Keep stale/unknown account IDs for visible review; never silently drop them.
 return {scope,effectiveFrom:v.effectiveFrom,assignments:{...v.assignments},notApplicable:[...v.notApplicable]};}catch{return null;}
}
export function reviewDraft(draft:MappingDraft,accounts=DEMO_ACCOUNTS) {
 const issues:string[]=[];
 const validDate=/^\d{4}-\d{2}-\d{2}$/.test(draft.effectiveFrom)&&Number.isFinite(Date.parse(draft.effectiveFrom+'T00:00:00Z'))&&new Date(draft.effectiveFrom+'T00:00:00Z').toISOString().slice(0,10)===draft.effectiveFrom;
 if(!validDate)issues.push('Choose a valid effective date.');
 for(const [id,line] of Object.entries(draft.assignments)){const a=accounts.find(a=>a.id===id);if(!a)issues.push(`A saved account (${id}) is missing. Remove it or reset the draft.`);else if(!leaf(line)||!canAssign(a,line))issues.push(`${a.code} ${a.name} needs review: it is inactive or has the wrong account type.`);}
 const unmapped=accounts.filter(a=>a.status==='ACTIVE'&&pnlAccount(a)&&!draft.assignments[a.id]);
 if(unmapped.length)issues.push(`${unmapped.length} active P&L account${unmapped.length===1?' is':'s are'} still unmapped.`);
 const lines=SUMMARY_PNL_LEAF_LINES.map(line=>({line,disposition:draft.notApplicable.includes(line)?'not_applicable':'mapped',accountIds:Object.keys(draft.assignments).filter(id=>draft.assignments[id]===line)}));
 for(const l of lines){if(l.disposition==='not_applicable'&&l.accountIds.length)issues.push(`${LINE_LABELS[l.line]} has accounts and cannot be not applicable.`);else if(l.disposition==='mapped'&&!l.accountIds.length)issues.push(`${LINE_LABELS[l.line]} needs accounts or an explicit not-applicable choice.`);}
 const mapping=issues.length?null:validateSummaryPnlMapping({effectiveFrom:draft.effectiveFrom,lines});
 const totals=Object.fromEntries(SUMMARY_PNL_LEAF_LINES.map(line=>[line,accounts.filter(a=>draft.assignments[a.id]===line).reduce((n,a)=>n+(a.pence??0),0)])) as Record<SummaryPnlLeafLine,number>;
 return {issues,unmapped,mapping,totals,derived:mapping&&accounts.filter(a=>draft.assignments[a.id]).every(a=>Number.isSafeInteger(a.pence))?deriveSummaryPnl(totals):null};
}

export function draftFromSummary(value:unknown,scope:string):MappingDraft {
 const mapping=validateSummaryPnlMapping(value);if(!mapping)throw Error('Mapping review required');
 return {scope,effectiveFrom:mapping.effectiveFrom,assignments:Object.fromEntries(mapping.lines.flatMap(l=>l.accountIds.map(id=>[id,l.line]))),notApplicable:mapping.lines.filter(l=>l.disposition==='not_applicable').map(l=>l.line)};
}
