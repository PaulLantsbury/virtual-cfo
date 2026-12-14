import test from 'node:test';
import assert from 'node:assert/strict';
import {planPriorities,activeFutureInputs,documentedMethods,methodReadiness,evidenceHref,baselineScopeKey} from '../src/lib/planning/workspace-priorities.ts';
import {reviewedPlanBaseline} from '../src/lib/planning/reviewed-plan-baseline.ts';
import {futureDefaults,projectFuture,futureBridge,LEVERS} from '../src/lib/planning/future-plan.ts';
import {reviewedBrowserMonth} from './reviewed-pages.test-fixture.ts';
const entries=['2025-01-01','2025-02-01','2025-03-01'].map((from,i)=>{const f=reviewedBrowserMonth(from,i);return {month:f.month,acquisition:f.acquisition};});
const reviewed=reviewedPlanBaseline(entries),base=reviewed.baseline30;
const vals=()=>Object.fromEntries(LEVERS.map(l=>[l.id,0]));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
test('three documented methods stay explicit Needs assumptions without fabricating an adapter',()=>{
 assert.deepEqual(documentedMethods.map(m=>m.id),['orders','spend-cpa','traffic-conversion']);
 for(const method of documentedMethods){const r=methodReadiness(method.id);assert.equal(r.canCalculate,false);assert.equal(r.state,'needs-assumptions');assert.match(r.message,/three months/);}
 assert.match(methodReadiness('traffic-conversion').message,/session/);assert.match(methodReadiness('spend-cpa').message,/separate from all other marketing/);
});
test('real-format checked baseline yields scoped review priorities, not sample opportunity amounts',()=>{
 assert.ok(reviewed);const p=planPriorities(reviewed);assert.ok(p.length>0&&p.length<=3);assert.equal(p[0].id,'costs');
 for(const item of p){assert.equal(item.scope,reviewed.bindings);assert.ok(['cac','costs','overheads'].includes(item.lever));assert.doesNotMatch(item.reason,/guaranteed|save £/);}
 assert.deepEqual(planPriorities(null),[]);
});
test('actual uncovered first-order and overhead costs rank as investigations before nonurgent cost exposure',()=>{
 const b=structuredClone(reviewed);b.baseline30.firstContributionTotal=0;b.baseline30.acquisitionSpend=5;b.baseline30.overheads=10000;
 const p=planPriorities(b);assert.equal(p[0].id,'overheads');assert.equal(p[1].id,'acquisition');assert.match(p[1].reason,/uncovered/);assert.equal(p[2].urgent,false);
});
test('source links disclose latest constituent month; local selection retains full immutable baseline scope',()=>{
 const priority=planPriorities(reviewed)[0],url=new URL(evidenceHref(priority,reviewed),'http://local.invalid');
 assert.equal(url.searchParams.get('reviewStore'),reviewed.bindings.company);assert.equal(url.searchParams.get('reviewFrom'),'2025-03-01');assert.equal(url.searchParams.get('reviewTo'),'2025-03-31');assert.equal(url.searchParams.get('reviewVersion'),'version-2');assert.equal(priority.scope.months.length,3);
});
test('unselected invalid inputs and the unavailable repeat pool never affect the retained model',()=>{
 const settings=futureDefaults(base),values={...vals(),costs:.1,repeat:20,cac:NaN,conversion:NaN,aov:NaN,overheads:NaN};
 const active=activeFutureInputs(settings,['costs','repeat'],values);assert.equal(active.repeat,0);assert.equal(active.cac,0);assert.equal(active.conversion,0);assert.equal(active.aov,0);assert.equal(active.overheads,0);assert.equal(active.costs,.1);
 assert.ok(projectFuture(base,active,'2026-12-14'));assert.equal(projectFuture(base,activeFutureInputs(settings,['cac'],values),'2026-12-14'),null);
});
test('shared settings remain shared while selected-change switches replace inactive inputs',()=>{
 const settings={...futureDefaults(base),spend:20,ongoing:1,setup:2},values={...vals(),costs:.1,cac:10};
 const a=activeFutureInputs(settings,['costs'],values),b=activeFutureInputs(settings,['cac'],values);
 assert.equal(a.cac,0);assert.equal(b.costs,0);assert.equal(a.spend,b.spend);assert.equal(a.ongoing,b.ongoing);assert.equal(b.cac,10);
});
test('unchanged model baseline/result/bridge reconcile for totals and per-order with no new engine',()=>{
 const defaults=futureDefaults(base),a=projectFuture(base,activeFutureInputs(defaults,[],vals()),'2026-12-14');assert.ok(a);near(a.ebitda,a.baseline);near(a.delta,0);
 const b=projectFuture(base,activeFutureInputs(defaults,['costs'],{...vals(),costs:.1}),'2026-12-14');near(b.delta,b.orders*.1);
 for(const perOrder of [true,false]){const rows=futureBridge(b,perOrder);near(rows.slice(1,-1).reduce((sum,r)=>sum+r.amount,rows[0].amount),rows.at(-1).amount);near(rows.at(-1).amount,perOrder?b.ebitda/b.orders:b.ebitda);}
});
test('zero, negative and missing model input remain unavailable rather than reuse a result',()=>{
 for(const changes of [{orders:0},{customers:0},{revenue:-1}])assert.equal(projectFuture({...base,...changes},futureDefaults(base),'2026-12-14'),null);
 for(const changes of [{spend:NaN},{ongoing:-1},{setup:-1},{months:0}])assert.equal(projectFuture(base,{...futureDefaults(base),...changes},'2026-12-14'),null);
});
test('source/date/store/revision/user change generates a new workspace identity',()=>{
 const key=baselineScopeKey(reviewed,'user-a');assert.notEqual(key,baselineScopeKey(reviewed,'user-b'));assert.equal(baselineScopeKey(null,'user-a'),'');
 for(const mutate of [b=>b.bindings.company='other',b=>b.bindings.months[0].versionId='replaced',b=>b.bindings.months[1].salesRevision='changed',b=>b.bindings.months[2].to='2025-03-30']){const next=structuredClone(reviewed);mutate(next);assert.notEqual(key,baselineScopeKey(next,'user-a'));}
});
