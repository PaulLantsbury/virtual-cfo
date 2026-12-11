import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
const file=new URL('../components/NewProfitLive.tsx',import.meta.url),source=fs.readFileSync(file,'utf8');
const ast=ts.createSourceFile(file.pathname,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const fn=name=>ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);
const compile=text=>ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}}).outputText;
const wrapper=compile(fn('NewProfitLive').getText(ast)).replace(/^import[^\n]*\n/gm,'').replace('export function','function');
const body=fn('ScopedNewProfitLive');
const refs=['initializedPeriod','autoCompareKey','rollingFallbackKey','manualCompare'];
const selected=body.body.statements.filter(n=>(ts.isVariableStatement(n)&&refs.includes(n.declarationList.declarations[0].name.getText(ast)))||(ts.isExpressionStatement(n)&&ts.isCallExpression(n.expression)&&n.expression.expression.getText(ast)==='useEffect')).map(n=>n.getText(ast)).join('\n');
assert.equal((selected.match(/useEffect\(/g)||[]).length,3);
const compiled=compile(selected);
const run=new Function('useRef','useEffect','requestedReportingRange','reportingComparisonRange','reportingRangeSources','newProfitLiveTotals','h','comparison',compiled);
function harness(){
 const calls=[];let activeKey,state;
 const render=h=>{
  const node=new Function('useAuth','useActiveStore','ScopedNewProfitLive','_jsx',wrapper+'; return NewProfitLive({});')(()=>({userId:h.userId}),()=>h.storeId,()=>{},(type,props,key)=>({key}));
  if(activeKey!==node.key){activeKey=node.key;state={slots:[]};}
  let index=0;const effects=[];
  run(v=>{const i=index++;return state.slots[i]??(state.slots[i]={current:v});},f=>effects.push(f),s=>({from:s.from,to:s.to}),()=>({from:'2025-11-01',to:'2025-11-30'}),()=>['complete'],()=>({}),h,{loading:false,loadingMonths:false,month:{}});
  effects.forEach(f=>f());
  return node.key;
 };
 const fixture=(userId,storeId,manual,{preference=true,period='custom',from='2026-11-01'}={})=>({userId,storeId,loadingMonths:false,months:[{}],reporting:{comparisonMonthTouched:manual,hasPreference:preference,selection:{period,view:'monthly',comparison:'none',from,to:'2026-11-30'},setAutomaticSelection:patch=>calls.push({userId,storeId,patch})}});
 return {render,fixture,calls};
}
test('manual A does not suppress a fresh B default, and returning A preserves explicit none',()=>{
 const x=harness();x.render(x.fixture('user','A',true));assert.deepEqual(x.calls,[]);
 x.render(x.fixture('user','B',false,{preference:false}));assert.deepEqual(x.calls,[{userId:'user',storeId:'B',patch:{period:'last-month',view:'monthly'}},{userId:'user',storeId:'B',patch:{comparison:'last-year'}}]);
 x.calls.length=0;x.render(x.fixture('user','A',true));assert.deepEqual(x.calls,[]);
});
test('automatic A cannot overwrite B saved explicit no-comparison',()=>{
 const x=harness();x.render(x.fixture('user','A',false));x.calls.length=0;
 x.render(x.fixture('user','B',true,{from:'2026-10-01'}));assert.deepEqual(x.calls,[]);
});
test('changing user resets choice refs even for the same company, while same-scope dates do not remount',()=>{
 const x=harness();const key=x.render(x.fixture('first','A',true));
 x.render(x.fixture('second','A',false));assert.deepEqual(x.calls,[{userId:'second',storeId:'A',patch:{comparison:'last-year'}}]);
 x.calls.length=0;assert.equal(x.render(x.fixture('first','A',true,{period:'last-week',from:'2026-10-01'})),key);assert.deepEqual(x.calls,[]);
});
test('sign-out and empty-store scopes never share the former company body',()=>{
 const x=harness();const a=x.render(x.fixture('user','A',true));
 const signedOut=x.render({...x.fixture(null,'',false),loadingMonths:true,months:[]});
 assert.notEqual(signedOut,a);x.calls.length=0;
 x.render(x.fixture('user','A',true));assert.deepEqual(x.calls,[]);
});

// Execute the candidate's actual comparison projections with isolated reader
// fixtures; this verifies current figures survive the nullable-scale gate.
const comparisonDeclarations=new Set(['selectedRange','compareRange','compareScale','partialMonthlyRolling','currentPeriod','compareAllowed','currentTotals','compareValue','actions','overviewCopy']);
const comparisonStatements=body.body.statements.filter(n=>ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>comparisonDeclarations.has(d.name.getText(ast))||d.name.getText(ast).includes('productCostGap'))).map(n=>n.getText(ast)).join('\n');
const comparisonProbe=new Function('h','comparison','perOrder','requestedReportingRange','profitReportingComparisonScale','newProfitLiveTotals','profitCostOpportunities','summaryText','buildProfitEngineActions','formatProfitPeriod','reportingRangeLabel','const currentPeriodLabel="friendly dates",comparisonLabel="friendly earlier dates";'+compile(comparisonStatements)+';return {compareScale,compareAllowed,currentTotals,previousRaw,comparisonSales:compareValue("sales"),actions,overviewCopy};');
const comparisonMath=await import('./profitComparison.ts');
function project(comparisonChoice,view,from,to){
 const values={sales:95000,cogs:40000,variable:10000,orders:100};
 const h={storeId:'store',month:{values,selection:{period:{from,to},edition:'fixture'}},reporting:{selection:{comparison:comparisonChoice,view,from,to}}};
 const prior={requestedRange:{from:'2026-06-01',to:'2026-08-31'},selection:{storeId:'store',edition:'fixture',period:{from:'2026-06-01',to:'2026-08-31'}},month:{values:{sales:300000,cogs:120000,variable:30000,orders:300}}};
 return comparisonProbe(h,prior,false,s=>({from:s.from,to:s.to}),comparisonMath.profitReportingComparisonScale,m=>m?.values??null,comparisonMath.profitCostOpportunities,()=> 'checked comparison summary',(current,previous)=>previous?[{key:'checked'}]:[],()=> 'friendly dates',()=> 'friendly dates');
}
test('monthly partial rolling withholds every comparative projection while retaining current figures',()=>{
 for(const range of [['2026-11-02','2026-11-30'],['2026-10-15','2026-11-14']]){
  const p=project('rolling','monthly',...range);
  assert.equal(p.currentTotals.sales,95000);assert.equal(p.compareScale,null);assert.equal(p.compareAllowed,false);
  for(const key of ['previousRaw','comparisonSales'])assert.equal(p[key],null,key);
  assert.deepEqual(p.actions,[]);assert.match(p.overviewCopy,/needs complete calendar months/);
 }
 assert.match(source,/comparison=\{compareAllowed\?previousRaw:null\}/);
 assert.match(source,/comparisonScale=\{compareScale\?\?0\}/);
});
test('whole-month, weekly custom-day and exact nonrolling projections remain supported',()=>{
 const month=project('rolling','monthly','2026-11-01','2026-11-30');
 assert.equal(month.compareAllowed,true);assert.equal(month.compareScale,1/3);assert.equal(month.comparisonSales,100000);
 const days=project('rolling','weekly','2026-11-02','2026-11-11');
 assert.equal(days.compareAllowed,true);assert.equal(days.compareScale,10/84);assert.ok(Math.abs(days.comparisonSales-3000000/84)<1e-8);
 for(const choice of ['last-year','custom']){const p=project(choice,'monthly','2026-10-15','2026-11-14');assert.equal(p.compareAllowed,true);assert.equal(p.compareScale,1);assert.equal(p.comparisonSales,300000);}
});
