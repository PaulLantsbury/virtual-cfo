/** One-use worker-custody entrypoint. Importing this file performs no I/O. */
import {open,lstat,realpath,unlink} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,isAbsolute,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDirectoryRefreshOnce,DIRECTORY_REVISION,directoryDigest} from './xero-directory-refresh-once.mjs';
import {readStagingXeroWorkerConfig} from './xero-worker.mjs';
export const CLI_REVISION='xero-directory-worker-cli-20261203-v2';
const OPERATION_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const must=x=>{if(!x)throw Error();};
const owned=s=>typeof process.getuid!=='function'||s.uid===process.getuid();
async function privateParent(path){must(typeof path==='string'&&isAbsolute(path)&&resolve(path)===path);const parent=dirname(path),s=await lstat(parent);must(s.isDirectory()&&!s.isSymbolicLink()&&(s.mode&0o777)===0o700&&owned(s)&&await realpath(parent)===parent);}
async function readApproval(path){await privateParent(path);const h=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const s=await h.stat();must(s.isFile()&&s.nlink===1&&(s.mode&0o777)===0o600&&owned(s)&&s.size>0&&s.size<=16384);const raw=await h.readFile('utf8');return {a:JSON.parse(raw),sha256:createHash('sha256').update(raw).digest('hex')};}finally{await h.close();}}
function argumentsFor(args){must(Array.isArray(args)&&[8,9].includes(args.length));const log=args.length===9;must(!log||args[8]==='--private-render-log-snapshot');const names=['--approval-file','--attempt-file','--snapshot-file','--approval-sha256'],out={};for(let i=0;i<8;i+=2){must(names.includes(args[i])&&!Object.hasOwn(out,args[i]));out[args[i]]=args[i+1];}must(Object.keys(out).length===4&&new Set(names.slice(0,3).map(k=>out[k])).size===3&&/^[a-f0-9]{64}$/.test(out['--approval-sha256']));return {...out,log};}
async function existingWorkerClient(env){const require=createRequire(new URL('../../lib/db/package.json',import.meta.url));const {Client}=require('pg');return new Client({connectionString:env.NIGHT_SCOUT_INTAKE_DATABASE_URL,ssl:{ca:env.NIGHT_SCOUT_STAGING_CA_PEM,rejectUnauthorized:true},connectionTimeoutMillis:5000,statement_timeout:30000,idle_in_transaction_session_timeout:15000});}
function validSnapshot(s,a){must(s&&Object.keys(s).sort().join(',')==='accounts,connectionId,kind,retrievedAt,sha256,storeId,tenantId'&&s.kind==='fresh_provider_directory');for(const k of ['connectionId','tenantId','storeId'])must(s[k]===a[k]);must(typeof s.retrievedAt==='string'&&new Date(s.retrievedAt).toISOString()===s.retrievedAt&&Date.parse(s.retrievedAt)<=Date.now()&&Date.now()-Date.parse(s.retrievedAt)<=900000);must(Array.isArray(s.accounts)&&s.accounts.length>0&&s.accounts.length<=1000&&s.accounts.every((x,i)=>Object.keys(x).sort().join(',')==='id,name,status,type'&&['id','name','type','status'].every(k=>typeof x[k]==='string'&&x[k].trim().length>0&&x[k].length<=(k==='type'||k==='status'?64:256))&&(i===0||s.accounts[i-1].id<x.id)));must(directoryDigest(s.accounts)===s.sha256);}
function emitFrames(serialized,operationId,kind,stdout){must(Buffer.byteLength(serialized)<=1_572_864);const sha256=createHash('sha256').update(serialized).digest('hex'),base64=Buffer.from(serialized).toString('base64'),count=Math.ceil(base64.length/4096);must(count>0&&count<=512);for(let index=0;index<count;index++)stdout(JSON.stringify({kind,operationId,index,count,sha256,data:base64.slice(index*4096,(index+1)*4096)})+'\n');return sha256;}
export async function runDirectoryRefreshCli({args,env,openClient=existingWorkerClient,fetchImpl=globalThis.fetch,stdout=()=>{},stderr=()=>{}}={}){

 let client,snapshotHandle,snapshotPath,snapshotCreated=false,snapshotComplete=false,clientFailed=false;
 const custody=Object.freeze(Object.fromEntries(['NIGHT_SCOUT_RUNTIME_ENV','NIGHT_SCOUT_XERO_STAGING_REFRESH_ENABLED','NIGHT_SCOUT_XERO_STAGING_PROJECT_REF','NIGHT_SCOUT_XERO_PERIOD_MODE','NIGHT_SCOUT_XERO_REPORT_FROM','NIGHT_SCOUT_XERO_REPORT_TO','NIGHT_SCOUT_XERO_CURRENCY','NIGHT_SCOUT_INTAKE_DATABASE_URL','NIGHT_SCOUT_STAGING_CA_PEM','NIGHT_SCOUT_XERO_CLIENT_ID','NIGHT_SCOUT_XERO_CLIENT_SECRET','NIGHT_SCOUT_XERO_ENVELOPE_MASTER_KEY','NIGHT_SCOUT_XERO_ENVELOPE_KEY_VERSION','RENDER_SERVICE_ID'].map(k=>[k,env?.[k]])));
 try{
  const paths=argumentsFor(args);const {a:input,sha256:approvalSha256}=await readApproval(paths['--approval-file']);must(approvalSha256===paths['--approval-sha256']);const a=Object.freeze({...input});
  must(a.cliRevision===CLI_REVISION&&a.revision===DIRECTORY_REVISION&&a.ownerApproved===true&&a.credentialRenewalApproved===true&&a.operation==='directory-only'&&typeof a.approvalReceipt==='string'&&a.approvalReceipt.length>0&&a.approvalReceipt.length<=200);
  must(paths.log===(a.transport==='private-render-log-snapshot'));
  must(OPERATION_ID.test(a.operationId)&&[undefined,'private-file','private-render-log-snapshot'].includes(a.transport));
  if(a.transport==='private-render-log-snapshot')must(a.privateLogDisclosureApproved===true&&typeof a.privateLogServiceId==='string'&&/^crn-[a-z0-9]+$/.test(a.privateLogServiceId)&&a.privateLogServiceId===custody.RENDER_SERVICE_ID);
  for(const k of ['connectionId','mappingVersionId','tenantId','storeId'])must(typeof a[k]==='string'&&OPERATION_ID.test(a[k]));
  must(a.attemptFile===paths['--attempt-file']&&a.snapshotFile===paths['--snapshot-file']&&Number.isInteger(a.expectedCredentialVersion)&&a.expectedCredentialVersion>0);
  const remaining=Date.parse(a.expiresAt)-Date.now();must(Number.isFinite(remaining)&&remaining>=65000&&remaining<=900000);
  // Validate the existing fixed worker target and custody before consuming the attempt.
  must(a.projectRef===readStagingXeroWorkerConfig(custody).projectRef);await privateParent(a.attemptFile);await privateParent(a.snapshotFile);
  const marker=await open(a.attemptFile,'wx',0o600);try{await marker.chmod(0o600);await marker.writeFile(JSON.stringify({cliRevision:CLI_REVISION,operationId:a.operationId,approvalSha256,startedAt:new Date().toISOString(),state:'attempt-consumed-no-automatic-retry'})+'\n');await marker.sync();}finally{await marker.close();}
  snapshotPath=a.snapshotFile;snapshotHandle=await open(snapshotPath,'wx',0o600);snapshotCreated=true;await snapshotHandle.chmod(0o600);
  client=await openClient(custody);client.on('error',()=>{clientFailed=true;});await client.connect();must(!clientFailed);
  const query=async(sql,args)=>{must(!clientFailed);const result=await client.query(sql,args);must(!clientFailed);return result;};
  const identity=(await query('SELECT current_user AS role,current_database() AS database')).rows;must(identity.length===1&&identity[0].role==='night_scout_import_login'&&identity[0].database==='postgres');
  const run=createDirectoryRefreshOnce({env:custody,query,fetchImpl:(url,options)=>{must(!clientFailed);return fetchImpl(url,options);},approval:a});const snapshot=await run();must(!clientFailed);validSnapshot(snapshot,a);
  const serialized=JSON.stringify(snapshot)+'\n';must(Buffer.byteLength(serialized)<=1_572_864);
  const snapshotFileSha256=createHash('sha256').update(serialized).digest('hex');
  await snapshotHandle.writeFile(serialized);await snapshotHandle.sync();await snapshotHandle.close();snapshotHandle=null;snapshotComplete=true;
  await client.end();must(!clientFailed);client=null;
  if(a.transport==='private-render-log-snapshot')emitFrames(serialized,a.operationId,'xero-directory-snapshot-frame-v1',stdout);
  stdout(JSON.stringify({state:'directory-snapshot-saved',operationId:a.operationId,transport:a.transport??'private-file',snapshotFileSha256,accountCount:snapshot.accounts.length,sha256:snapshot.sha256,retrievedAt:snapshot.retrievedAt})+'\n');return 0;
 }catch{stderr('Xero directory attempt stopped; inspect private attempt receipt and reconcile before any further attempt\n');return 1;}
 finally{if(snapshotHandle)try{await snapshotHandle.close();}catch{}if(snapshotCreated&&!snapshotComplete)try{await unlink(snapshotPath);}catch{}if(client)try{await client.end();}catch{}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){process.exitCode=await runDirectoryRefreshCli({args:process.argv.slice(2),env:process.env,stdout:text=>process.stdout.write(text),stderr:text=>process.stderr.write(text)});}
