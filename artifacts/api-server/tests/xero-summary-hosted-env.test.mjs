import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {EventEmitter} from 'node:events';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
test('actual hosted build forwards only named public mapping flag and defaults off without leaking server values',async()=>{
 const url=new URL('../build-hosted.mjs',import.meta.url);
 const source=(await readFile(url,'utf8')).replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(url.href));
 for(const enabled of [false,true]){
  const calls=[];const env={PATH:'/fictional/bin',NIGHT_SCOUT_XERO_SUMMARY_MAPPING_ENABLED:'true',NIGHT_SCOUT_XERO_CLIENT_SECRET:'must-not-forward',NIGHT_SCOUT_XERO_STAGING_OWNER_ID:'must-not-forward',VITE_UNREVIEWED_VALUE:'must-not-forward',...(enabled?{VITE_XERO_SUMMARY_MAPPING_ENABLED:'true'}:{})};
  const context={process:{env,platform:'darwin',execPath:'/fictional/node'},fileURLToPath,dirname,resolve,URL,createRequire:()=>({resolve:()=>'/fictional/vite/package.json'}),spawn:(command,args,options)=>{calls.push({command,args,options});const child=new EventEmitter();queueMicrotask(()=>child.emit('exit',0));return child;}};
  await vm.runInNewContext(`(async()=>{${source}})()`,context);
  assert.equal(calls.length,3);
  for(const c of calls){assert.equal(c.options.env.VITE_XERO_SUMMARY_MAPPING_ENABLED,enabled?'true':undefined);assert.equal(c.options.env.NIGHT_SCOUT_XERO_SUMMARY_MAPPING_ENABLED,undefined);assert.ok(!JSON.stringify(c.options.env).includes('must-not-forward'));}
  assert.equal(calls[1].options.env.BASE_PATH,'/');
 }
});
