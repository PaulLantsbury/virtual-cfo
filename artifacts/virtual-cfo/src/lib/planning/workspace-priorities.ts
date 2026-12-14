import type {ReviewedPlanBaseline} from './reviewed-plan-baseline.ts';
import {readFutureDrafts,writeFutureDrafts,type Lever,type FutureInput,type FutureDraft} from './future-plan.ts';
export type Priority={id:'acquisition'|'overheads'|'costs';title:string;reason:string;source:string;route:string;lever:Lever;exposure:number;urgent:boolean;scope:ReviewedPlanBaseline['bindings']};
/** Ranked review order, not a prediction or an opportunity-value score. */
export function planPriorities(reviewed:ReviewedPlanBaseline|null):Priority[]{
 if(!reviewed)return [];
 const b=reviewed.baseline30;
 if(!Object.values(b).every(Number.isFinite)||b.orders<=0)return [];
 const result:Priority[]=[],after=b.beforeAds-b.advertising,shortfall=b.acquisitionSpend-b.firstContributionTotal;
 if(b.acquisitionSpend>0)result.push({id:'acquisition',title:shortfall>0?'Check the paid first-order shortfall':'Check what the next paid customer contributes',reason:shortfall>0?`The starting figures leave £${shortfall.toFixed(2)} of matched acquisition spend uncovered by first orders, before overheads.`:'Matched acquisition spend and first-order costs are available. Check their economics before changing the budget; later repeat profit and funding are not established.',source:'Growth & Marketing',route:'/new-marketing?tab=acquisition',lever:'cac',exposure:Math.max(0,shortfall),urgent:shortfall>0,scope:reviewed.bindings});
 if(after<b.overheads)result.push({id:'overheads',title:'Review how contribution covers overheads',reason:`Historical contribution after advertising is £${after.toFixed(2)}, against £${b.overheads.toFixed(2)} overheads excluding depreciation, in the starting figures. Check the gap before committing to extra costs.`,source:'Profit Engine',route:'/profit-engine',lever:'overheads',exposure:b.overheads-after,urgent:true,scope:reviewed.bindings});
 const cost=b.revenue-b.beforeAds;
 if(cost>0)result.push({id:'costs',title:'Check the cost of serving an order',reason:`Recorded product and variable order costs are £${(cost/b.orders).toFixed(2)} per original order in the starting figures. Verify supplier terms and service before assuming a reduction; this is not evidence that these costs are excessive.`,source:'Profit Engine',route:'/profit-engine',lever:'costs',exposure:cost,urgent:false,scope:reviewed.bindings});
 return result.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.exposure-a.exposure||a.id.localeCompare(b.id)).slice(0,3);
}
export function activeFutureInputs(settings:FutureInput,chosen:Lever[],values:Record<Lever,number>):FutureInput {
 return {...settings,...Object.fromEntries((['cac','conversion','repeat','aov','costs','overheads'] as const).map(k=>[k,k!=='repeat'&&chosen.includes(k)?values[k]:0]))};
}
export const documentedMethods=[{id:'orders',label:'Order assumptions'},{id:'spend-cpa',label:'Spend & CPA'},{id:'traffic-conversion',label:'Traffic & conversion'}] as const;
export function methodReadiness(id:string){
 const common='The current starting point combines three months into weighted 30-day net economics. It does not supply the separate original product AOV, refund events, returned-stock cost recovery, delivery/fulfilment/payment costs and staff/other-overhead amounts required by this method.';
 return {state:'needs-assumptions' as const,canCalculate:false as const,message:common+(id==='traffic-conversion'?' A verified whole-site session and eligible-order conversion baseline is also needed.':id==='spend-cpa'?' Paid acquisition spend must also be separate from all other marketing spend in the same scenario period.':' No sample monthly values or zero cost splits will fill these gaps.')};
}
export function evidenceHref(priority:Priority,reviewed:ReviewedPlanBaseline){
 const url=new URL(priority.route,'http://local.invalid'),last=reviewed.bindings.months.at(-1)!;
 url.searchParams.set('reviewStore',reviewed.bindings.company);url.searchParams.set('reviewFrom',last.from);url.searchParams.set('reviewTo',last.to);url.searchParams.set('reviewVersion',last.versionId);
 return url.pathname+url.search;
}
export const baselineScopeKey=(baseline:ReviewedPlanBaseline|null,user:string|null)=>baseline&&user?JSON.stringify({user,source:baseline.bindings}):'';

/** Browser-only custody; exact-source checks and optimistic conflict detection precede writes. */
export function saveWorkspaceDraft(storage:Pick<Storage,'getItem'|'setItem'>,key:string,expected:FutureDraft[],draft:FutureDraft,bindings:ReviewedPlanBaseline['bindings'],allowed:boolean){
 if(!allowed||!key||JSON.stringify(draft.reviewedBindings)!==JSON.stringify(bindings)||draft.reviewedBindings?.company!==bindings.company)throw Error('A ready signed-in scope and the exact checked source are required.');
 if(draft.reviewDate<=draft.today)throw Error('Choose a future review date.');
 const latest=readFutureDrafts(storage,key);
 if(JSON.stringify(latest)!==JSON.stringify(expected))throw Error('Browser drafts changed in another tab. Reload before saving.');
 const next=[structuredClone(draft),...latest];writeFutureDrafts(storage,key,next);return next;
}
export function reviewWorkspaceDraft(storage:Pick<Storage,'getItem'|'setItem'>,key:string,draft:FutureDraft,notes:string,bindings:ReviewedPlanBaseline['bindings'],allowed:boolean,at:string){
 if(!allowed||!key||!notes.trim()||notes.length>1000||JSON.stringify(draft.reviewedBindings)!==JSON.stringify(bindings))throw Error('A current checked source and review notes are required.');
 const latest=readFutureDrafts(storage,key);
 if(JSON.stringify(latest.find(d=>d.id===draft.id))!==JSON.stringify(draft))throw Error('This draft changed in another tab. Reload before editing.');
 const next=latest.map(d=>d.id===draft.id?{...d,notes:notes.trim(),history:[...d.history,{at,note:'Review recorded: '+notes.trim()}]}:d);
 writeFutureDrafts(storage,key,next);return next;
}
