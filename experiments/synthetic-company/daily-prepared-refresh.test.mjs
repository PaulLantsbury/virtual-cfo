import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {refreshAfterDailyReceipt,initializePreparedReporting,verifyPreparedSourceClosure,PREPARED_REFRESH_LIMITS,PREPARED_SOURCE_WEBSITE} from './daily-prepared-refresh.mjs';
import {renderDailyCli} from './daily-render-wrapper.mjs';
import {OPERATOR_PURPOSE,OPERATOR_CLOCK_SQL} from './daily-operator.mjs';
import {DAILY_PROGRAMME_SCOPE,DAILY_PROGRAMME_PURPOSE} from './daily-programme.mjs';
function binding(){
 const user='prepared_fixture_login',scope={...DAILY_PROGRAMME_SCOPE};
 return {purpose:OPERATOR_PURPOSE,syntheticOnly:true,scope,connection:{host:'/private/tmp/fictional-prepared-socket',port:5432,database:'postgres',user,password:'fictional-test-only',ssl:false},initialThrough:'2026-11-04',ceiling:'2026-11-05',appendApproved:true,programme:{purpose:DAILY_PROGRAMME_PURPOSE,scope,initialThrough:'2026-11-04',ceiling:'2026-11-05',days:[{day:'2026-11-05',expectedThrough:'2026-11-04',materialSha256:'0'.repeat(64),reviewRef:'fictional-reviewed-day'}]},expected:{callerRole:'daily_capability_invoker',ownerRole:'daily_capability_owner',schemaOwner:'daily_capability_reviewer',memberships:[{role:'daily_capability_invoker',member:user,adminOption:false,inheritOption:false,setOption:true},{role:'daily_prepared_refresh',member:user,adminOption:false,inheritOption:false,setOption:true}],preparedRefresh:{role:'daily_prepared_refresh',catalogHash:'a'.repeat(64),reviewAccepted:true}}};
}
const receipt=state=>({state,mode:'append',day:'2026-11-05',mutationAttempted:state==='committed-reconciled'});
function setup(options={}){
 const b=binding(),events=[],sql=[];let role=b.connection.user,transaction=false,preparedCalls=0,publishedCalls=0,preflights=0,connected=0,ended=0,clocks=0,wrote=false,sourceChecks=0;
 const stamp={server_now:'2026-11-06T02:00:00Z',london_day:'2026-11-06',cutoff:'2026-11-05',london_hour:2,london_minute:0};if(options.evening){stamp.server_now='2026-11-06T15:00:00Z';stamp.london_hour=15;}
 const client={on(){},async connect(){connected++;events.push('connect');},async end(){ended++;events.push('end');},async query(query,args){sql.push(query);
  if(query.includes("current_setting('server_version_num')"))return {rows:[{current_role:options.badLogin?'other':role,session_role:b.connection.user,server_version:170000}]};
  if(query.startsWith('SELECT g.generation::text source_generation')){sourceChecks++;return {rows:[{source_generation:options.sourceChanges&&sourceChecks===2?'43':options.sourceGeneration??'42',through_day:options.throughDay??'2026-11-05',prepared_exists:options.alreadyPrepared===true}]};}
  if(query===OPERATOR_CLOCK_SQL){clocks++;return {rows:[{...stamp,...(options.outside||options.clockChanges&&clocks===2?{london_hour:3}:{})}]};}
  if(query.startsWith("SELECT set_config('role'")){role=args[0];events.push('set-role');return {rows:[]};}
  if(query==='SELECT current_user AS current_role,session_user AS session_role')return {rows:[{current_role:options.badEffective?'other':role,session_role:b.connection.user}]};
  if(query.startsWith('BEGIN')){assert.equal(transaction,false);transaction=true;wrote=false;}
  if(query.startsWith('INSERT INTO'))wrote=true;
  if(query==='COMMIT'||query==='ROLLBACK'){transaction=false;if(query==='COMMIT'&&wrote&&options.commitLoss)throw Error('postgres://private-details-must-not-escape');}
  return {rows:[]};
 }};
 const deps={createClient:()=>client,verifySource:async()=>{events.push('verify-source');if(options.badSource)throw Error('private-source-detail');},preflight:async()=>{preflights++;assert.equal(transaction,true,'Catalogue must run inside its own bounded read-only snapshot');assert.ok(sql.at(-1)==='SET LOCAL search_path=pg_catalog');events.push('preflight');if(options.badPreflight)throw Error('private-catalogue-detail');},prepare:async(db,scope,{now})=>{
  preparedCalls++;events.push('prepare');assert.equal(scope.storeId,b.scope.storeId);assert.equal(now().toISOString(),options.evening?'2026-11-06T15:00:00.000Z':'2026-11-06T02:00:00.000Z');
  if(options.prepareHang)return new Promise(()=>{});
  if(options.prepareFail)throw Error('private-financial-source-detail');
  return db.transaction(async tx=>{await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');return {sourceGeneration:options.badBundle?'43':'42',records:[{}]};});
 },publish:async(db,bundle)=>{publishedCalls++;events.push('publish');if(options.publishHang)return new Promise(()=>{});return db.transaction(async tx=>{await tx.query('INSERT INTO fictional_prepared_table VALUES (1)');return {state:options.unchanged?'unchanged':'published',sourceGeneration:bundle.sourceGeneration,months:1};});},...(options.processMs?{processMs:options.processMs}:{})};
 return {b,events,sql,deps,stats:()=>({preparedCalls,publishedCalls,preflights,connected,ended})};
}
test('pinned copied closure exactly matches the frozen reviewed website source',async()=>{
 const result=await verifyPreparedSourceClosure();assert.deepEqual(result,{state:'prepared-source-verified',files:34,websiteVersion:PREPARED_SOURCE_WEBSITE});
 let reads=0;await assert.rejects(verifyPreparedSourceClosure({read:async path=>{reads++;const b=await readFile(path);return path.pathname.endsWith('/MANIFEST.json')?Buffer.concat([b,Buffer.from(' ')]):b;}}),/manifest-differs/);assert.equal(reads,1);
 reads=0;await assert.rejects(verifyPreparedSourceClosure({read:async path=>{reads++;const b=await readFile(path);return path.pathname.endsWith('/prepared-financial-result.mjs')?Buffer.concat([b,Buffer.from(' ') ]):b;}}),/file-differs/);assert.ok(reads>1);
});
test('only known append/already-recorded receipts open one refresh client and publish once',async()=>{
 for(const state of ['committed-reconciled','already-recorded-inspect']){const f=setup({unchanged:state==='already-recorded-inspect'}),r=await refreshAfterDailyReceipt({binding:f.b,receipt:receipt(state)},f.deps);assert.equal(r.state,'prepared-refresh-confirmed');assert.equal(r.financialPublicationKnown,true);assert.equal(r.financialAppendRepeated,false);assert.deepEqual(f.stats(),{preparedCalls:1,publishedCalls:1,preflights:2,connected:1,ended:1});assert.ok(f.events.indexOf('verify-source')<f.events.indexOf('connect'));assert.ok(f.sql.some(s=>s.startsWith("SELECT set_config('search_path','pg_catalog'")));assert.equal(f.sql.filter(s=>s==='SET LOCAL search_path=pg_catalog').length,2);}
});
test('unknown, inspection, skipped or unreviewed input never connects or prepares',async()=>{
 for(const r of [null,{...receipt('committed-reconciled'),mode:'inspect'},receipt('outside-london-window'),receipt('unknown-outcome-inspect-independently'),{...receipt('committed-reconciled'),mutationAttempted:false},{...receipt('already-recorded-inspect'),mutationAttempted:true}]){const f=setup();await assert.rejects(refreshAfterDailyReceipt({binding:f.b,receipt:r},f.deps));assert.equal(f.stats().connected,0);assert.equal(f.stats().preparedCalls,0);}
 for(const change of [b=>b.appendApproved=false,b=>delete b.expected.preparedRefresh,b=>b.expected.preparedRefresh.reviewAccepted=false,b=>b.scope.currency='USD']){const f=setup();change(f.b);await assert.rejects(refreshAfterDailyReceipt({binding:f.b,receipt:receipt('committed-reconciled')},f.deps));assert.equal(f.stats().connected,0);}
});
test('source/catalogue/identity/window failures are masked and do not publish',async()=>{
 for(const options of [{badSource:true},{badPreflight:true},{badLogin:true},{badEffective:true},{outside:true},{prepareFail:true},{clockChanges:true}]){
  const f=setup(options);await assert.rejects(refreshAfterDailyReceipt({binding:f.b,receipt:receipt('committed-reconciled')},f.deps),e=>{assert.equal(e.message,'prepared-refresh-stopped');assert.equal(e.financialPublicationKnown,true);assert.equal(e.preparedPublicationAttempted,false);assert.equal(e.preparedOutcomeUnknown,false);return true;});assert.equal(f.stats().publishedCalls,0);assert.equal(f.stats().connected,options.badSource?0:1);
 }
});
test('publication acknowledgement loss preserves known finance and uncertain derived outcome without retry',async()=>{
 const f=setup({commitLoss:true});await assert.rejects(refreshAfterDailyReceipt({binding:f.b,receipt:receipt('committed-reconciled')},f.deps),e=>{assert.equal(e.operatorErrorClass,'prepared-refresh-outcome-inspect-independently');assert.equal(e.financialPublicationKnown,true);assert.equal(e.preparedPublicationAttempted,true);assert.equal(e.preparedOutcomeUnknown,true);assert.doesNotMatch(JSON.stringify(e),/postgres|private-details/);return true;});assert.equal(f.stats().publishedCalls,1);assert.equal(f.stats().connected,1);
});
test('separate refresh deadline bounds a stalled prepare or publication and never repeats either',async()=>{
 assert.equal(PREPARED_REFRESH_LIMITS.processMs,180000);assert.equal(PREPARED_REFRESH_LIMITS.cleanupMs,3000);
 for(const during of ['prepareHang','publishHang']){const f=setup({[during]:true,processMs:20}),start=Date.now();await assert.rejects(refreshAfterDailyReceipt({binding:f.b,receipt:receipt('committed-reconciled')},f.deps),e=>{assert.equal(e.operatorErrorClass,'prepared-refresh-deadline');assert.equal(e.financialPublicationKnown,true);assert.equal(e.preparedOutcomeUnknown,during==='publishHang');return true;});assert.ok(Date.now()-start<1000);assert.equal(f.stats().preparedCalls,1);assert.equal(f.stats().publishedCalls,during==='publishHang'?1:0);assert.ok(f.stats().ended>=1);}
});
test('Render hook is explicit, sequenced after the closed ordinary operator, and cleans up once',async()=>{
 const b=binding(),seen=[];const deps={stage:async()=>({path:'/private/tmp/fictional-prepared-binding.json',cleanup:async()=>seen.push('cleanup')}),readBinding:async()=>{seen.push('read-binding');return b;},invoke:async args=>{seen.push('operator-start');assert.deepEqual(args,['--enabled','--recurring','--mode=append','--binding-file=/private/tmp/fictional-prepared-binding.json']);seen.push('operator-ended');return receipt('committed-reconciled');},refresh:async({binding,receipt:r})=>{seen.push('refresh');assert.equal(binding,b);assert.equal(r.state,'committed-reconciled');return {state:'prepared-refresh-confirmed'};}};
 const r=await renderDailyCli(['--enabled','--recurring','--mode=append','--refresh-prepared'],deps);assert.equal(r.preparedRefresh.state,'prepared-refresh-confirmed');assert.deepEqual(seen,['read-binding','operator-start','operator-ended','refresh','cleanup']);
});
test('Render disabled/unflagged/inspect/outside/uncertain paths preserve ordinary behavior and never refresh',async()=>{
 let staged=0,refreshed=0;const deps={stage:async()=>{staged++;return {path:'/private/tmp/fake-binding',cleanup:async()=>{}};},readBinding:async()=>binding(),invoke:async()=>receipt('outside-london-window'),refresh:async()=>{refreshed++;}};
 assert.deepEqual(await renderDailyCli(['--recurring','--refresh-prepared'],deps),{state:'disabled',mode:'inspect',connections:0});assert.equal(staged,0);
 for(const args of [['--enabled','--refresh-prepared'],['--enabled','--recurring','--mode=inspect','--refresh-prepared']])await assert.rejects(renderDailyCli(args,deps),/requires-recurring-append/);
 assert.equal(staged,0);
 await renderDailyCli(['--enabled','--recurring','--mode=append'],deps);await renderDailyCli(['--enabled','--recurring','--mode=append','--refresh-prepared'],deps);assert.equal(refreshed,0);
 const unknown=new Error('private ordinary failure');unknown.operatorErrorClass='unknown-outcome-inspect-independently';await assert.rejects(renderDailyCli(['--enabled','--recurring','--mode=append','--refresh-prepared'],{...deps,invoke:async()=>{throw unknown;}}),e=>e===unknown);assert.equal(refreshed,0);
});

test('standalone initialization uses its reviewed current source pin outside the recurring window without financial append',async()=>{
 const f=setup({evening:true});f.b.appendApproved=false;f.b.expected.preparedRefresh.initialPublication={sourceGeneration:'42',throughDay:'2026-11-05'};
 const r=await initializePreparedReporting({binding:f.b},f.deps);assert.equal(r.state,'prepared-initialization-confirmed');assert.equal(r.financialAppendAttempted,false);assert.equal(r.sourceGeneration,'42');assert.deepEqual(f.stats(),{preparedCalls:1,publishedCalls:1,preflights:2,connected:1,ended:1});assert.equal(f.sql.filter(q=>q.startsWith('SELECT g.generation::text source_generation')).length,2);assert.ok(!f.sql.some(q=>q.includes('append_completed_day')||q.includes('inspect_daily_receipt')));
 // The same outside-window clock remains rejected for the recurring purpose.
 const daily=setup({evening:true});daily.b.expected.preparedRefresh.initialPublication={sourceGeneration:'41',throughDay:'2026-11-04'};await assert.rejects(refreshAfterDailyReceipt({binding:daily.b,receipt:receipt('committed-reconciled')},daily.deps));assert.equal(daily.stats().preparedCalls,0);
 const stale=setup();stale.b.expected.preparedRefresh.initialPublication={sourceGeneration:'41',throughDay:'2026-11-04'};assert.equal((await refreshAfterDailyReceipt({binding:stale.b,receipt:receipt('committed-reconciled')},stale.deps)).state,'prepared-refresh-confirmed','A consumed initial pin does not gate later approved daily refreshes');
});
test('initialization refuses missing/stale/already-published source pins and checks generation again before publication',async()=>{
 const missing=setup();await assert.rejects(initializePreparedReporting({binding:missing.b},missing.deps));assert.equal(missing.stats().connected,0);
 for(const options of [{sourceGeneration:'43'},{throughDay:'2026-11-04'},{sourceChanges:true},{alreadyPrepared:true},{badBundle:true}]){
  const f=setup(options);f.b.expected.preparedRefresh.initialPublication={sourceGeneration:'42',throughDay:'2026-11-05'};await assert.rejects(initializePreparedReporting({binding:f.b},f.deps),e=>{assert.equal(e.preparedPurpose,'initialize');assert.equal(e.financialPublicationKnown,false);assert.equal(e.mutationAttempted,false);assert.equal(e.preparedPublicationAttempted,false);return true;});assert.equal(f.stats().publishedCalls,0);
 }
 const future=setup();future.b.expected.preparedRefresh.initialPublication={sourceGeneration:'42',throughDay:'2026-11-06'};await assert.rejects(initializePreparedReporting({binding:future.b},future.deps));assert.equal(future.stats().publishedCalls,0);
});
test('initialization acknowledgement loss records only derived uncertainty and makes no retry',async()=>{
 const f=setup({commitLoss:true});f.b.expected.preparedRefresh.initialPublication={sourceGeneration:'42',throughDay:'2026-11-05'};await assert.rejects(initializePreparedReporting({binding:f.b},f.deps),e=>{assert.equal(e.preparedPurpose,'initialize');assert.equal(e.operatorErrorClass,'prepared-refresh-outcome-inspect-independently');assert.equal(e.financialPublicationKnown,false);assert.equal(e.mutationAttempted,false);assert.equal(e.preparedOutcomeUnknown,true);return true;});assert.equal(f.stats().publishedCalls,1);
});
test('Render initialization flag is a separate purpose and cannot invoke the ordinary operator or daily refresh',async()=>{
 let staged=0,read=0,initialized=0,cleaned=0;const b=binding(),deps={stage:async()=>{staged++;return {path:'/private/tmp/fictional-initial-binding',cleanup:async()=>{cleaned++;}};},readBinding:async()=>{read++;return b;},invoke:async()=>{throw Error('Financial operator must not run');},refresh:async()=>{throw Error('Recurring refresh must not run');},initialize:async({binding:input})=>{initialized++;assert.equal(input,b);return {state:'prepared-initialization-confirmed',financialAppendAttempted:false};}};
 const r=await renderDailyCli(['--initialize-prepared'],deps);assert.equal(r.state,'prepared-initialization-confirmed');assert.deepEqual([staged,read,initialized,cleaned],[1,1,1,1]);
 for(const extra of ['--enabled','--recurring','--mode=append','--refresh-prepared','--verify-delivery'])await assert.rejects(renderDailyCli(['--initialize-prepared',extra],deps),/separate-purpose/);assert.equal(staged,1);
});
