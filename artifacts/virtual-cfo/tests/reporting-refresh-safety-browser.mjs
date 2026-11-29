// Independent disposable browser test. Every external request is mocked/blocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,origin,months,store,otherStore} from './cfo-comparison-browser-fixture.mjs';
const original=months[2];
const baseListing={contract:'history-availability-v2',verification:'sealed-candidates-only',requiresReadValidation:true,storeId:store,currency:'GBP',timezone:'Europe/London',edition:original.month.selection.edition,anchor:'2024-11-01',months:months.map(({month:m})=>({...m.selection.period,snapshotId:m.selection.versionId,versionId:m.selection.versionId,versions:[{versionId:m.selection.versionId,status:'selected',kind:'base'}]}))};
const changed=structuredClone(original.response);changed.versionId=changed.snapshotId=changed.metadata.versionId='revised-browser-version';changed.sales.netProductSales=8000;changed.profit={state:'complete',grossProfit:3500,contributionBeforeMarketing:3000,contribution:2300,ebitda:400};
const revised=structuredClone(baseListing);const selected=revised.months.at(-1);selected.versionId=selected.snapshotId=changed.versionId;selected.versions=[{versionId:original.response.versionId,status:'invalidated',kind:'base'},{versionId:changed.versionId,status:'selected',kind:'expense-correction'}];
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const focus=page=>page.evaluate(()=>window.dispatchEvent(new Event('visibilitychange')));
async function chooseMarch(page){const c=page.getByRole('region',{name:'Reporting controls',exact:true});await c.getByRole('button',{name:'Custom',exact:true}).click();await page.getByLabel('Custom start date',{exact:true}).fill('2025-03-01');await page.getByLabel('Custom end date',{exact:true}).fill('2025-03-31');await page.getByRole('button',{name:'Apply dates',exact:true}).click();}
test('availability refresh hides old figures, binds revised versions and refuses withdrawn, failed and different-store authority',async()=>{
 let mode='original',block=null,started=null;const reads=[];const forbiddenRequests=[];
 await fixture({viewport:{width:1440,height:1000},secondStore:true,forbiddenRequests},async(page,context)=>{
  page.setDefaultTimeout(15000);
  await context.route('**/api/**',async route=>{const req=route.request(),u=new URL(req.url());assert.equal(req.method(),'GET');assert.equal(u.origin,origin);const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});reads.push({path:u.pathname,version:u.searchParams.get('versionId'),store:u.searchParams.get('storeId'),mode});
   if(u.pathname==='/api/history-reporting/months'){
    if(block){started.resolve();await block.promise;}
    if(mode==='failure')return json({private:'never display this body'},503);
    if(mode==='withdrawn'||u.searchParams.get('storeId')!==store)return json({...baseListing,storeId:u.searchParams.get('storeId'),months:[]});
    return json(mode==='revised'?revised:baseListing);
   }
   if(u.pathname==='/api/history-reporting'){
    // Deliberately permit an older already-running read to finish during refresh.
    await new Promise(r=>setTimeout(r,75));
    return json(u.searchParams.get('versionId')===changed.versionId?changed:months.find(m=>m.month.selection.period.from===u.searchParams.get('from'))?.response??{state:'unavailable'});
   }
   return json({state:'unavailable'},503);
  });
  await page.goto(origin+'/dashboard');await chooseMarch(page);await page.waitForFunction(()=>document.querySelector('.sv-outcome strong')?.textContent==='£90');
  block=gate();started=gate();await focus(page);await started.promise;
  await page.waitForFunction(()=>document.querySelector('.sv-outcome strong')?.textContent!=='£90');
  assert.equal(await page.locator('.sv-outcome strong').first().innerText(),'Loading…','Authority recheck must hide older numbers');
  mode='revised';block.resolve();block=null;
  await page.waitForFunction(()=>document.querySelector('.sv-outcome strong')?.textContent==='£80');
  assert.ok(reads.some(r=>r.version===changed.versionId),'New authority must start a new explicitly bound read');
  mode='withdrawn';await focus(page);await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('No reporting months could be verified'));
  assert.equal(await page.locator('.sv-outcome strong').first().innerText(),'—');
  mode='original';await page.reload();await page.waitForFunction(()=>document.querySelector('.sv-outcome strong')?.textContent==='£90');
  const before=reads.filter(r=>r.path==='/api/history-reporting/months').length;mode='failure';await focus(page);await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('Reviewed months could not be loaded'));
  assert.equal(await page.locator('.sv-outcome strong').first().innerText(),'—');assert.doesNotMatch(await page.locator('main').innerText(),/never display this body/);
  await new Promise(r=>setTimeout(r,250));assert.equal(reads.filter(r=>r.path==='/api/history-reporting/months').length,before+1,'No automatic failure retry');
  mode='original';await page.reload();await page.waitForFunction(()=>document.querySelector('.sv-outcome strong')?.textContent==='£90');
  await page.getByRole('combobox',{name:'Active store'}).selectOption(otherStore);await page.waitForFunction(()=>document.querySelector('.sv-outcome strong')?.textContent==='—');
  assert.ok(reads.some(r=>r.store===otherStore));assert.deepEqual(forbiddenRequests,[]);
 });
});
