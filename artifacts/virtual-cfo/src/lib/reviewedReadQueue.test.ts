import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewedReadQueue} from './reviewedReadQueue.ts';
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
const control=()=>{let resolve!:(v:unknown)=>void,reject!:(v:unknown)=>void;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const signal=()=>new AbortController().signal;
test('combined page consumers share identical active reads, max two, and never cache completed success',async()=>{
 const queue=createReviewedReadQueue(),gates=Array.from({length:4},control);let calls=0,active=0,max=0;
 const read=(n:number)=>async()=>{calls++;active++;max=Math.max(max,active);const value=await gates[n].promise;active--;return value;};
 const first=queue('user:month1','token',signal(),read(0)),duplicate=queue('user:month1','token',signal(),read(1));
 const second=queue('user:month2','token',signal(),read(2)),third=queue('user:month3','token',signal(),read(3));
 await tick();assert.equal(calls,2);assert.equal(max,2);
 gates[0].resolve('one');assert.equal(await first,'one');assert.equal(await duplicate,'one');await tick();assert.equal(calls,3);
 gates[2].resolve('two');gates[3].resolve('three');await Promise.all([second,third]);
 assert.equal(await queue('user:month1','token',signal(),async()=>{calls++;return 'fresh';}),'fresh');assert.equal(calls,4);
});
test('different user, store/date keys and credentials never join',async()=>{
 const queue=createReviewedReadQueue();let calls=0;
 const values=await Promise.all(['a:store1:Jan','b:store1:Jan','a:store2:Jan','a:store1:Feb'].map(key=>queue(key,'token',signal(),async()=>++calls)));
 assert.equal(new Set(values).size,4);
 const gate=control(),old=queue('a:store1:Jan','old-token',signal(),()=>gate.promise),fresh=queue('a:store1:Jan','new-token',signal(),async()=>99);assert.equal(await fresh,99);gate.resolve(1);assert.equal(await old,1);
});
test('one consumer cancelling does not abort another; last cancellation stops underlying work',async()=>{
 const queue=createReviewedReadQueue(),a=new AbortController(),b=new AbortController(),gate=control();let underlying:AbortSignal|undefined;
 const first=queue('key','token',a.signal,s=>{underlying=s;return gate.promise;}),second=queue('key','token',b.signal,async()=>0);
 await tick();a.abort();await assert.rejects(first);assert.equal(underlying?.aborted,false);gate.resolve(42);assert.equal(await second,42);
 const last=new AbortController(),pending=queue('last','token',last.signal,async s=>{underlying=s;return new Promise((_,reject)=>s.addEventListener('abort',()=>reject(s.reason),{once:true}));});await tick();last.abort();await assert.rejects(pending);assert.equal(underlying?.aborted,true);
});
test('cancelled queued work never starts, and a failure is never retried or cached',async()=>{
 const queue=createReviewedReadQueue(1),gate=control(),first=queue('busy','token',signal(),()=>gate.promise),cancel=new AbortController();let calls=0;
 const queued=queue('cancel','token',cancel.signal,async()=>++calls);cancel.abort();await assert.rejects(queued);gate.resolve(null);await first;await tick();assert.equal(calls,0);
 await assert.rejects(queue('fail','token',signal(),async()=>{calls++;throw Error('controlled');}));assert.equal(calls,1);
 assert.equal(await queue('fail','token',signal(),async()=>++calls),2);
});
test('deduplicated consumers receive separate JSON objects, not mutable shared evidence',async()=>{
 const queue=createReviewedReadQueue(),gate=control();
 const a=queue('same','token',signal(),()=>gate.promise),b=queue('same','token',signal(),()=>gate.promise);
 gate.resolve({source:{version:'original'}});const first=await a as any,second=await b as any;
 first.source.version='changed';assert.equal(second.source.version,'original');
});
test('uncloneable responses reject every consumer safely and release queue capacity',async()=>{
 const queue=createReviewedReadQueue(1),gate=control();
 const a=queue('bad','token',signal(),()=>gate.promise),b=queue('bad','token',signal(),()=>gate.promise);
 const results=Promise.allSettled([a,b]);gate.resolve({privateFunction:()=>null});
 const settled=await results;assert.ok(settled.every(item=>item.status==='rejected'&&item.reason.message==='The reporting response could not be shared safely.'));
 assert.equal(await queue('next','token',signal(),async()=>42),42);
});

test('current cash/baseline requests pass queued chart history without exceeding two active requests',async()=>{
 const queue=createReviewedReadQueue(),gates=Array.from({length:5},control),started=[];
 const run=n=>async()=>{started.push(n);return gates[n].promise;};
 const runningA=queue('history-a','token',signal(),run(0),'background');
 const runningB=queue('history-b','token',signal(),run(1),'background');
 const chartC=queue('history-c','token',signal(),run(2),'background');
 const chartD=queue('history-d','token',signal(),run(3),'background');
 const selected=queue('selected-cash','token',signal(),run(4),'current');
 await tick();assert.deepEqual(started,[0,1]);gates[0].resolve(null);await runningA;await tick();assert.deepEqual(started,[0,1,4]);
 gates[4].resolve(null);await selected;await tick();assert.deepEqual(started,[0,1,4,2]);
 gates[1].resolve(null);gates[2].resolve(null);await tick();gates[3].resolve(null);await Promise.all([runningB,chartC,chartD]);
});

test('current subscriber promotes an identical queued background read, still using one request and isolated results',async()=>{
 const queue=createReviewedReadQueue(1),busy=control(),started=[];
 const head=queue('busy','token',signal(),()=>busy.promise,'background');
 const earlier=queue('earlier-chart','token',signal(),async()=>{started.push('earlier');return 1;},'background');
 const history=queue('selected-month','token',signal(),async()=>{started.push('selected');return {n:2};},'background');
 const selected=queue('selected-month','token',signal(),async()=>{throw Error('Must deduplicate');},'current');
 busy.resolve(null);await head;const [a,b]=await Promise.all([history,selected]);assert.deepEqual(started.slice(0,1),['selected']);assert.notEqual(a,b);await earlier;
});
