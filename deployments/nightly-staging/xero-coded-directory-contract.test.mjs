import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {CODED_CAPTURE_CONTRACT,CODED_FRAME_KIND,validateCodedDirectorySnapshot,reconstructCodedDirectoryFrames,codedDirectoryReceiptProjection} from './xero-coded-directory-contract.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const expected={connectionId:'11111111-1111-4111-8111-111111111111',tenantId:'22222222-2222-4222-8222-222222222222',storeId:'33333333-3333-4333-8333-333333333333',operationId:'44444444-4444-4444-8444-444444444444'};
function fixture(){const accounts=[{id:'a',name:'Fictional A',type:'REVENUE',status:'ACTIVE',code:'200'},{id:'b',name:'Fictional B',type:'REVENUE',status:'ACTIVE',code:'200'},{id:'c',name:'Bank',type:'BANK',status:'ACTIVE',code:null}];const snapshot={kind:'fresh_provider_coded_directory',capture:{contract:CODED_CAPTURE_CONTRACT,unfiltered:true,bodyComplete:true,responseBytes:999,accountCount:3},connectionId:expected.connectionId,tenantId:expected.tenantId,storeId:expected.storeId,retrievedAt:new Date().toISOString(),sha256:hash(JSON.stringify(accounts)),accounts};const bytes=JSON.stringify(snapshot)+'\n',sha=hash(bytes),encoded=Buffer.from(bytes).toString('base64');const frames=[{kind:CODED_FRAME_KIND,operationId:expected.operationId,index:0,count:1,sha256:sha,data:encoded}];const receipt={state:'coded-directory-snapshot-saved',operationId:expected.operationId,transport:'private-render-log-snapshot',snapshotFileSha256:sha,accountCount:3,sha256:snapshot.sha256,retrievedAt:snapshot.retrievedAt};return {snapshot,bytes,frames,receipt};}
test('coded frames reconstruct exact snapshot and prospective receipt preserves IDs/codes without declaring DB acceptance',()=>{const f=fixture();const result=reconstructCodedDirectoryFrames(f.frames,f.receipt,expected);assert.deepEqual(result.snapshot,f.snapshot);const projection=codedDirectoryReceiptProjection(result.snapshot,expected);assert.deepEqual(projection.accountCodes,{a:'200',b:'200'});assert.equal(projection.sourceSnapshotId,hash(f.bytes));assert.equal(projection.accountCount,3);assert.deepEqual(Object.keys(projection.accounts[0]).sort(),['id','name','status','type']);assert.equal(projection.snapshotDigest,undefined);assert.equal(projection.complete,undefined);assert.equal(projection.reviewedBy,undefined);});
test('wrong target, old timestamps, changed codes/digest and missing completeness cannot pass snapshot validation',()=>{for(const change of [s=>s.storeId=expected.tenantId,s=>s.retrievedAt='2000-01-01T00:00:00.000Z',s=>s.accounts[0].code='999',s=>s.capture.bodyComplete=false,s=>s.capture.unfiltered=false,s=>s.capture.accountCount=2,s=>s.capture.responseBytes=1048577,s=>s.accounts[0].Balance=1]){const f=fixture();change(f.snapshot);assert.throws(()=>validateCodedDirectorySnapshot(f.snapshot,expected));}});
test('dropped, duplicated, reordered, foreign-operation, legacy-kind or corrupted frames are rejected',()=>{for(const mutate of [f=>f.frames=[],f=>f.frames.push({...f.frames[0]}),f=>f.frames[0].index=1,f=>f.frames[0].operationId=expected.tenantId,f=>f.frames[0].kind='xero-directory-snapshot-frame-v1',f=>f.frames[0].data='!!!!',f=>f.receipt.accountCount=2,f=>f.receipt.transport='public-log',f=>f.frames[0].data=f.frames[0].data.slice(0,-4)+'AAAA']){const f=fixture();mutate(f);assert.throws(()=>reconstructCodedDirectoryFrames(f.frames,f.receipt,expected));}});
test('missing code is allowed only for non-P&L and can never be reconstructed as fictional code',()=>{const f=fixture();f.snapshot.accounts[0].code=null;f.snapshot.sha256=hash(JSON.stringify(f.snapshot.accounts));assert.throws(()=>validateCodedDirectorySnapshot(f.snapshot,expected));});

test('multi-frame canonical bytes retain source identity; whitespace-reencoded snapshots reject',()=>{
 const f=fixture();f.snapshot.accounts=Array.from({length:40},(_,i)=>({id:`account-${String(i).padStart(3,'0')}`,name:'N'.repeat(220),type:'REVENUE',status:'ACTIVE',code:'200'}));f.snapshot.capture.accountCount=40;f.snapshot.capture.responseBytes=20000;f.snapshot.sha256=hash(JSON.stringify(f.snapshot.accounts));
 const encode=bytes=>{const b=Buffer.from(bytes).toString('base64'),count=Math.ceil(b.length/4096),sha=hash(bytes);return {frames:Array.from({length:count},(_,index)=>({kind:CODED_FRAME_KIND,operationId:expected.operationId,index,count,sha256:sha,data:b.slice(index*4096,(index+1)*4096)})),receipt:{...f.receipt,snapshotFileSha256:sha,accountCount:40,sha256:f.snapshot.sha256}};};
 const good=encode(JSON.stringify(f.snapshot)+'\n');assert.ok(good.frames.length>1);assert.equal(reconstructCodedDirectoryFrames(good.frames,good.receipt,expected).snapshot.accounts.length,40);
 const noncanonical=encode(JSON.stringify(f.snapshot,null,2)+'\n');assert.throws(()=>reconstructCodedDirectoryFrames(noncanonical.frames,noncanonical.receipt,expected));
});

test('rehashed malformed UTF8 frames reject even when lossy decoding would match canonical JSON and account digest',()=>{
 const f=fixture();f.snapshot.accounts[0].name='\ufffdfictional A';f.snapshot.sha256=hash(JSON.stringify(f.snapshot.accounts));
 const valid=Buffer.from(JSON.stringify(f.snapshot)+'\n');const replacement=Buffer.from('\ufffd');const index=valid.indexOf(replacement);assert.ok(index>=0);
 const invalid=Buffer.concat([valid.subarray(0,index),Buffer.from([0xff]),valid.subarray(index+replacement.length)]);
 assert.equal(invalid.toString('utf8'),valid.toString('utf8'));
 const sha=hash(invalid);f.frames[0].data=invalid.toString('base64');f.frames[0].sha256=sha;f.receipt.snapshotFileSha256=sha;f.receipt.sha256=f.snapshot.sha256;
 assert.throws(()=>reconstructCodedDirectoryFrames(f.frames,f.receipt,expected),/Coded directory evidence unavailable/);
});

test('rehashed BOM-prefixed JSON rejects while the unchanged canonical bytes remain valid',()=>{
 const f=fixture();assert.equal(reconstructCodedDirectoryFrames(f.frames,f.receipt,expected).snapshot.accounts.length,3);
 const bytes=Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(f.bytes,'utf8')]);const sha=hash(bytes);
 assert.equal(new TextDecoder('utf-8',{fatal:true}).decode(bytes),f.bytes);
 f.frames[0].data=bytes.toString('base64');f.frames[0].sha256=sha;f.receipt.snapshotFileSha256=sha;
 assert.throws(()=>reconstructCodedDirectoryFrames(f.frames,f.receipt,expected),/Coded directory evidence unavailable/);
});
