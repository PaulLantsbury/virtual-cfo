/** Actual hosted wrapper, real Vite/server builds; only install is replaced
 * with an offline assertion against already-installed locked dependencies. */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,chmod,readdir,readFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {fileURLToPath} from 'node:url';import {join,dirname,resolve} from 'node:path';
const exec=promisify(execFile),root=fileURLToPath(new URL('../../../',import.meta.url));
test('actual hosted wrapper keeps Cash default-off and forwards only the named public opt-in',{timeout:120000},async()=>{
 const temporary=await mkdtemp('/tmp/night-scout-hosted-cash-build-');
 try{
  for(const flag of [undefined,'true']){
   const receipt=join(temporary,'install-receipt.json'),installer=join(temporary,'pnpm');
   const privateNames=['NIGHT_SCOUT_CASH_COMMENTARY_REVIEW_ENABLED','NIGHT_SCOUT_CASH_COMMENTARY_REVIEW_EXPIRES_AT','NIGHT_SCOUT_PRIVATE_BUILD_CANARY','VITE_UNAPPROVED_CASH_CANARY','NIGHT_SCOUT_CASH_MODEL_ENABLED','NIGHT_SCOUT_CASH_MODEL','NIGHT_SCOUT_CASH_PROMPT_VERSION','NIGHT_SCOUT_CASH_MAX_OUTPUT_TOKENS','NIGHT_SCOUT_CASH_MODEL_BUDGET_USD','OPENAI_API_KEY','NIGHT_SCOUT_CASH_REJECTED_DIAGNOSTIC_ENABLED'];
   await writeFile(installer,'#!'+process.execPath+'\n'+`const assert=require('node:assert/strict');assert.equal(process.argv[2],'install');assert.equal(process.env.VITE_CASH_COMMENTARY_REVIEW_ENABLED,${JSON.stringify(flag)??'undefined'});for(const name of ${JSON.stringify(privateNames)})assert.equal(process.env[name],undefined);require('node:fs').writeFileSync(${JSON.stringify(receipt)},JSON.stringify(process.argv.slice(2)));`);await chmod(installer,0o700);
   const canary='FICTIONAL_PRIVATE_CASH_BUILD_CANARY_20261210';
   const env={...process.env,PATH:temporary+':'+dirname(process.execPath)+':'+(process.env.PATH??''),NODE_ENV:'production',VITE_SUPABASE_URL:'https://fictional-project.supabase.co',VITE_SUPABASE_ANON_KEY:'fictional-public-key',NIGHT_SCOUT_CASH_COMMENTARY_REVIEW_ENABLED:canary,NIGHT_SCOUT_CASH_COMMENTARY_REVIEW_EXPIRES_AT:canary,NIGHT_SCOUT_PRIVATE_BUILD_CANARY:canary,VITE_UNAPPROVED_CASH_CANARY:canary};
   for(const name of privateNames)env[name]=canary;
   delete env.VITE_CASH_COMMENTARY_REVIEW_ENABLED;if(flag!==undefined)env.VITE_CASH_COMMENTARY_REVIEW_ENABLED=flag;
   await exec(process.execPath,['artifacts/api-server/build-hosted.mjs'],{cwd:root,env,maxBuffer:8*1024*1024});
   assert.deepEqual(JSON.parse(await readFile(receipt,'utf8')),['install','--frozen-lockfile','--prod=false','--filter','@workspace/api-server...','--filter','@workspace/virtual-cfo...']);
   const assets=resolve(root,'artifacts/virtual-cfo/dist/public/assets'),names=(await readdir(assets)).filter(n=>n.endsWith('.js'));
   const bundles=(await Promise.all(names.map(n=>readFile(join(assets,n),'utf8')))).join('\n');
   assert.equal(bundles.includes('/private/cash-commentary'),flag==='true');
   assert.equal(bundles.includes('Recheck sources'),flag==='true');
   assert.equal(bundles.includes(canary),false);
   assert.ok((await readFile(resolve(root,'artifacts/api-server/dist/index.mjs'),'utf8')).length>1000);
  }
 }finally{await rm(temporary,{recursive:true,force:true});}
});
