/** Exercises the actual hosted build wrapper and real Vite/server builds.
 * Already-installed locked dependencies are reused; only its install subprocess
 * is replaced with a no-network check. No app/server/provider is started. */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,chmod,readdir,readFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {fileURLToPath} from 'node:url';import {join,dirname,resolve} from 'node:path';
const exec=promisify(execFile),root=fileURLToPath(new URL('../../../',import.meta.url));
test('actual hosted wrapper forwards the single observed public flag while excluding private environment',{timeout:120000},async()=>{
 const temporary=await mkdtemp('/tmp/night-scout-hosted-observed-build-'),receipt=join(temporary,'install-receipt.txt');
 try{
  const installer=join(temporary,'pnpm');
  await writeFile(installer,'#!/bin/sh\n[ "$1" = "install" ] || exit 99\n[ "$VITE_OBSERVED_SUPPLEMENT_DISPLAY" = "true" ] || exit 97\n[ -z "$NIGHT_SCOUT_PRIVATE_BUILD_CANARY" ] || exit 98\nprintf "%s\\n" "$*" > '+JSON.stringify(receipt)+'\nexit 0\n');await chmod(installer,0o700);
  const canary='FICTIONAL_PRIVATE_SECRET_MUST_NOT_ENTER_OBSERVED_BROWSER_20261130';
  const env={...process.env,PATH:temporary+':'+dirname(process.execPath)+':'+(process.env.PATH??''),NODE_ENV:'production',VITE_OBSERVED_SUPPLEMENT_DISPLAY:'true',VITE_SUPABASE_URL:'https://fictional-project.supabase.co',VITE_SUPABASE_ANON_KEY:'fictional-public-key',NIGHT_SCOUT_PRIVATE_BUILD_CANARY:canary};
  await exec(process.execPath,['artifacts/api-server/build-hosted.mjs'],{cwd:root,env,maxBuffer:8*1024*1024});
  assert.match(await readFile(receipt,'utf8'),/^install --frozen-lockfile --prod=false --filter @workspace\/api-server\.\.\. --filter @workspace\/virtual-cfo\.\.\./);
  const assets=resolve(root,'artifacts/virtual-cfo/dist/public/assets'),names=(await readdir(assets)).filter(n=>n.endsWith('.js'));assert.ok(names.length>0);
  const bundles=(await Promise.all(names.map(n=>readFile(join(assets,n),'utf8')))).join('\n');
  assert.ok(bundles.includes('/api/supplemental-reporting/observed'),'The production browser must retain the observed endpoint when enabled through the real hosted wrapper');
  assert.ok(bundles.includes('observed-supplement'),'The enabled browser query key must survive production dead-code elimination');
  assert.equal(bundles.includes(canary),false,'Unrelated private environment must not be bundled');
  assert.ok((await readFile(resolve(root,'artifacts/api-server/dist/index.mjs'),'utf8')).length>1000,'The same hosted wrapper completes the real server build');
 }finally{await rm(temporary,{recursive:true,force:true});}
});
