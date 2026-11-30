// Isolated mock-only browser checks. Never attaches to the owner's browser.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {fixture,origin,store,otherStore} from './cfo-comparison-browser-fixture.mjs';
const controlPath=process.env.NIGHT_SCOUT_PRIVATE_COMMENTARY_CONTROL_PATH;
const controls=controlPath?JSON.parse(fs.readFileSync(controlPath,'utf8')).cases:[];
const paragraph=ids=>controls.find(c=>JSON.stringify([...c.selected].sort())===JSON.stringify([...ids].sort()))?.text||'Disposable checked October Cash paragraph for private browser testing. The totals alone do not establish a cause.';
if(process.env.NIGHT_SCOUT_TEST_DEFAULT_OFF==='true')test('private preview is unavailable and makes no private request with flag off',async()=>{const requests=[];await fixture({},async page=>{await page.route('**/api/cash-insight-preview?*',async route=>{requests.push(route.request().url());await route.abort();});await page.goto(origin+'/private/cash-commentary');await page.getByRole('heading',{name:'404 Page Not Found'}).waitFor();assert.equal(await page.getByTestId('private-cash-paragraph').count(),0);});assert.deepEqual(requests,[]);});
else for(const width of [1440,390])test(`private Cash preview loading/selection/failure isolation at ${width}px`,async()=>{
 const calls=[],forbidden=[];
 await fixture({viewport:{width,height:1000},secondStore:true,forbiddenRequests:forbidden},async(page)=>{
  let failure=false,delay=0;
  await page.route('**/api/cash-insight-preview?*',async route=>{
   const req=route.request(),url=new URL(req.url());assert.equal(req.method(),'GET');
   assert.deepEqual([...url.searchParams.keys()].sort(),['currency','from','possibleCauseIds','storeId','to']);
   const selected=JSON.parse(url.searchParams.get('possibleCauseIds'));calls.push({storeId:url.searchParams.get('storeId'),from:url.searchParams.get('from'),selected});
   if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
   if(failure)return route.fulfill({status:503,contentType:'application/json',body:'{"state":"unavailable"}'});
   if(url.searchParams.get('from')!=='2026-10-01')return route.fulfill({status:200,contentType:'application/json',body:'{"state":"unavailable"}'});
   const response={contract:'cash-insight-preview-v1',state:'supported',scope:{storeId:url.searchParams.get('storeId'),currency:'GBP',from:'2026-10-01',to:'2026-10-31',timezone:'Europe/London'},verification:'member-authorised-current-selected-read-snapshot',checkedAt:new Date().toISOString(),availableCauseIds:['supplierCredit','providerSettlements'],selectedCauseIds:selected,commentary:{text:paragraph(selected),status:'requires-human-review',canPublish:false,author:'application-rendered'}};
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)});
  });
  await page.goto(origin+'/private/cash-commentary');
  await page.getByRole('heading',{name:'Cash commentary review'}).waitFor();
  await page.getByTestId('private-cash-paragraph').waitFor();
  assert.equal(calls.at(-1).storeId,store);assert.deepEqual(calls.at(-1).selected,[]);
  await page.getByLabel('Bills and other costs recorded as owed',{exact:true}).check();await page.getByTestId('private-cash-paragraph').waitFor();
  await page.getByLabel('Money waiting for payment providers to pay out',{exact:true}).check();await page.getByTestId('private-cash-paragraph').waitFor();
  assert.deepEqual(calls.at(-1).selected,['providerSettlements','supplierCredit']);
  // Record a clearly labelled MOCKED screen, never evidence of live acceptance.
  if(process.env.NIGHT_SCOUT_SCREENSHOT_DIR){await page.evaluate(()=>{const b=document.createElement('p');b.textContent='DISPOSABLE MOCK — NOT LIVE DATABASE ACCEPTANCE';b.style.cssText='background:#65451c;color:white;padding:12px;font-weight:bold';document.querySelector('.private-cash-preview')?.prepend(b);});await page.screenshot({path:`${process.env.NIGHT_SCOUT_SCREENSHOT_DIR}/private-cash-mocked-${width}.png`,fullPage:true});await page.locator('.private-cash-draft').evaluate(el=>{const label=document.createElement('p');label.textContent='DISPOSABLE MOCK — NOT LIVE ACCEPTANCE';label.style.cssText='font-weight:bold;color:#ffd58a';el.prepend(label);});await page.locator('.private-cash-draft').screenshot({path:`${process.env.NIGHT_SCOUT_SCREENSHOT_DIR}/private-cash-draft-mocked-${width}.png`});}
  delay=500;await page.getByLabel('Month',{exact:true}).fill('2026-11');
  await page.getByRole('status').filter({hasText:'Checking the selected records'}).waitFor();assert.equal(await page.getByTestId('private-cash-paragraph').count(),0);
  await page.getByRole('alert').filter({hasText:'not available'}).waitFor();assert.equal(await page.getByTestId('private-cash-paragraph').count(),0);
  delay=0;await page.getByLabel('Month',{exact:true}).fill('2026-10');await page.getByTestId('private-cash-paragraph').waitFor();assert.deepEqual(calls.at(-1).selected,[]);
  failure=true;await page.getByLabel('Bills and other costs recorded as owed',{exact:true}).click();await page.getByRole('alert').filter({hasText:'not available'}).waitFor();assert.equal(await page.getByTestId('private-cash-paragraph').count(),0);
  failure=false;await page.getByRole('button',{name:'Check again',exact:true}).click();await page.getByTestId('private-cash-paragraph').waitFor();
  await page.getByRole('combobox',{name:'Active store'}).selectOption(otherStore);await page.getByTestId('private-cash-paragraph').waitFor();assert.equal(calls.at(-1).storeId,otherStore);assert.deepEqual(calls.at(-1).selected,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 });
 assert.deepEqual(forbidden,[]);
});
