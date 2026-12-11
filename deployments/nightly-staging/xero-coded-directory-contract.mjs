/** Pure sanitized capture/transport contract. No I/O, credentials, append or acceptance authority. */
import {createHash} from 'node:crypto';
import {parseSummaryDirectoryCapture} from '../../experiments/xero/summary-directory-capture.mjs';
export const CODED_CAPTURE_CONTRACT='xero-coded-directory-capture-20261211-v1';
export const CODED_FRAME_KIND='xero-coded-directory-snapshot-frame-v1';
const fail=()=>{throw Error('Coded directory evidence unavailable');};
const must=x=>{if(!x)fail();};
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
const keys=(x,expected)=>plain(x)&&Object.keys(x).sort().join(',')===expected;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
/** Validates syntax, binding, digest and transport attestations, not external provider truth. */
export function validateCodedDirectorySnapshot(s,expected,{now=Date.now()}={}){
 must(keys(s,'accounts,capture,connectionId,kind,retrievedAt,sha256,storeId,tenantId')&&s.kind==='fresh_provider_coded_directory');
 for(const k of ['connectionId','tenantId','storeId'])must(uuid(s[k])&&s[k]===expected?.[k]);
 must(typeof s.retrievedAt==='string'&&Number.isFinite(Date.parse(s.retrievedAt))&&new Date(s.retrievedAt).toISOString()===s.retrievedAt&&Date.parse(s.retrievedAt)<=now&&now-Date.parse(s.retrievedAt)<=900000);
 must(keys(s.capture,'accountCount,bodyComplete,contract,responseBytes,unfiltered')&&s.capture.contract===CODED_CAPTURE_CONTRACT&&s.capture.unfiltered===true&&s.capture.bodyComplete===true&&Number.isInteger(s.capture.responseBytes)&&s.capture.responseBytes>0&&s.capture.responseBytes<=1048576);
 must(Array.isArray(s.accounts)&&s.accounts.length>0&&s.accounts.length<=1000&&s.capture.accountCount===s.accounts.length);
 must(s.accounts.every((a,i)=>keys(a,'code,id,name,status,type')&&['id','name','type','status'].every(k=>typeof a[k]==='string'&&a[k].trim()===a[k]&&a[k].length>0&&a[k].length<=(k==='type'||k==='status'?64:256))&&(a.code===null||typeof a.code==='string'&&a.code.trim()===a.code&&a.code.length>0&&a.code.length<=256)&&(i===0||s.accounts[i-1].id<a.id)));
 const parsed=parseSummaryDirectoryCapture({Accounts:s.accounts.map(a=>({AccountID:a.id,Name:a.name,Type:a.type,Status:a.status,Code:a.code}))});
 must(JSON.stringify(parsed)===JSON.stringify(s.accounts)&&/^[a-f0-9]{64}$/.test(s.sha256)&&hash(JSON.stringify(s.accounts))===s.sha256);
 return s;
}
/** Consumes only a complete, ordered exact-operation frame set and matching final receipt. */
export function reconstructCodedDirectoryFrames(records,receipt,expected,options){
 must(Array.isArray(records)&&records.length>0&&records.length<=512&&uuid(expected?.operationId));
 must(keys(receipt,'accountCount,operationId,retrievedAt,sha256,snapshotFileSha256,state,transport')&&receipt.state==='coded-directory-snapshot-saved'&&receipt.transport==='private-render-log-snapshot'&&receipt.operationId===expected.operationId&&/^[a-f0-9]{64}$/.test(receipt.snapshotFileSha256));
 const base64=records.map((r,i)=>{must(keys(r,'count,data,index,kind,operationId,sha256')&&r.kind===CODED_FRAME_KIND&&r.operationId===expected.operationId&&r.index===i&&r.count===records.length&&r.sha256===receipt.snapshotFileSha256&&typeof r.data==='string'&&r.data.length>0&&r.data.length<=4096&&r.data.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(r.data));return r.data;}).join('');
 const bytes=Buffer.from(base64,'base64');must(bytes.length>0&&bytes.length<=1572864&&bytes.toString('base64')===base64&&hash(bytes)===receipt.snapshotFileSha256);
 let s,serialized;try{serialized=new TextDecoder('utf-8',{fatal:true}).decode(bytes);s=JSON.parse(serialized);}catch{fail();}
 validateCodedDirectorySnapshot(s,expected,options);must(bytes.equals(Buffer.from(JSON.stringify(s)+'\n','utf8')));must(receipt.accountCount===s.accounts.length&&receipt.sha256===s.sha256&&receipt.retrievedAt===s.retrievedAt);
 return Object.freeze({snapshot:s,snapshotFileSha256:receipt.snapshotFileSha256});
}
/** Prospective append inputs only: PG canonical digest/reviewer/completeness acceptance remain separate. */
export function codedDirectoryReceiptProjection(snapshot,expected,options){
 const s=validateCodedDirectorySnapshot(snapshot,expected,options);
 return Object.freeze({connectionId:s.connectionId,tenantId:s.tenantId,storeId:s.storeId,retrievedAt:s.retrievedAt,sourceSnapshotId:hash(JSON.stringify(s)+'\n'),accountCount:s.accounts.length,accounts:Object.freeze(s.accounts.map(({id,name,type,status})=>Object.freeze({id,name,type,status}))),accountCodes:Object.freeze(Object.fromEntries(s.accounts.filter(a=>a.code!==null).map(a=>[a.id,a.code])))});
}
