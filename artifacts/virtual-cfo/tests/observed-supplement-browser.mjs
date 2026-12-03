// Isolated loopback browser checks: fictional auth, generated finite observations,
// no user Chrome profile, live database, provider/model request or hosted mutation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,origin,store} from './cfo-comparison-browser-fixture.mjs';
import {prepareDailyObservedSupplement,aggregateDailyObservedSupplement} from '../../../experiments/synthetic-company/daily-observed-supplement.mjs';
import {publicObservedRange} from '../../../experiments/synthetic-company/observed-supplement-reader.mjs';
import {OBSERVED_SUPPLEMENT_REVIEW} from '../../../experiments/synthetic-company/observed-supplement-review.mjs';
const now=new Date('2026-11-30T11:30:00.000Z'),pin=OBSERVED_SUPPLEMENT_REVIEW.pin;
const material=prepareDailyObservedSupplement({pin,observedAt:now.toISOString()},{now});
const aggregate=(from,to)=>aggregateDailyObservedSupplement(material.body,pin,{from,to},{now});
const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
const controls=page=>page.getByRole('region',{name:'Reporting controls',exact:true});
const kpi=(page,title,kind='.gm-kpi')=>page.locator(kind).filter({hasText:new RegExp('^'+title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).locator('strong').first();
async function custom(page,from,to){await controls(page).getByRole('button',{name:'Custom',exact:true}).click();await page.getByLabel('Custom start date',{exact:true}).fill(from);await page.getByLabel('Custom end date',{exact:true}).fill(to);await page.getByRole('button',{name:'Apply dates',exact:true}).click();await controls(page).getByRole('button',{name:'Weekly',exact:true}).click();}
async function navigate(page,name){const menu=page.getByRole('button',{name:'Open navigation',exact:true});if(await menu.isVisible())await menu.click();await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name,exact:true}).click();}
const cardText=async(page,title,kind)=>kpi(page,title,kind).innerText();

for(const width of [1440,390])test(`finite November observations populate Cash and all Growth tabs at ${width}px without inventing profit or cohorts`,{timeout:120000},async()=>{
 assert.equal(store,pin.storeId);
 const requests=[],forbiddenRequests=[];let errorRange=null,holdRange=null,releaseHeld=null;
 const week=aggregate('2026-11-23','2026-11-29');
 await fixture({viewport:{width,height:1000},forbiddenRequests},async(page,context)=>{
  await page.clock.setFixedTime(now);
  await context.route('**/api/supplemental-reporting/observed*',async route=>{
   const u=new URL(route.request().url()),scope={storeId:u.searchParams.get('storeId'),currency:u.searchParams.get('currency'),from:u.searchParams.get('from'),to:u.searchParams.get('to')};
   assert.equal(u.origin,origin);assert.equal(route.request().method(),'GET');requests.push(scope);
   if(scope.from===holdRange)await new Promise(resolve=>{releaseHeld=resolve;});
   if(scope.from===errorRange)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Observed check unavailable'})});
   try{const raw={state:'supported',...aggregate(scope.from,scope.to)},body=publicObservedRange(raw,scope);assert.equal('identityWitnesses'in body,false);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});}
   catch{return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({state:'unavailable',contract:'synthetic-observed-range-v1',reason:'Not covered'})});}
  });
  await page.goto(origin+'/new-cash-control');await controls(page).waitFor();await custom(page,'2026-11-23','2026-11-29');
  await page.waitForFunction(()=>[...document.querySelectorAll('.nc-kpi')].some(e=>e.textContent.startsWith('Bank cash at selected period end')&&e.querySelector('strong')?.textContent==='£369,703.27'));
  assert.equal(await cardText(page,'Operating cash generated','.nc-kpi'),'£24,199.40');
  assert.equal(await cardText(page,'Profit (EBITDA)','.nc-kpi'),'—');assert.equal(await cardText(page,'Cash generated less profit','.nc-kpi'),'—');
  assert.match(await page.locator('main').innerText(),/open month.*complete costs|complete costs.*open month/i);
  await navigate(page,'Scout’s View');
  await page.waitForFunction(()=>[...document.querySelectorAll('.sv-outcome')].some(e=>e.textContent.startsWith('Bank balance')&&e.querySelector('strong')?.textContent==='£369,703'));
  assert.equal(await cardText(page,'Operating cash generated','.sv-outcome'),'£24,199');
  assert.equal(await cardText(page,'Sales','.sv-outcome'),new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0}).format(week.revenue.netProductSales/100));
  assert.equal(await cardText(page,'Profit · EBITDA','.sv-outcome'),'—');
  assert.match(await page.locator('.owner-briefing').innerText(),/Complete costs and profit for these dates are not yet established/);
  const observedCashLink=page.locator('.sv-verdict').getByRole('link',{name:'Review the dated cash activity',exact:true});
  assert.equal(await observedCashLink.getAttribute('href'),'/new-cash-control');
  await observedCashLink.click();
  await page.waitForFunction(()=>document.querySelector('.nc-kpi strong')?.textContent==='£369,703.27');
  assert.equal(await cardText(page,'Operating cash generated','.nc-kpi'),'£24,199.40');

  await navigate(page,'Growth & Marketing');
  const expectedCac=money(week.spend.acquisition/week.customers.paidFirstCustomers);
  await page.waitForFunction(v=>[...document.querySelectorAll('.gm-kpi')].some(e=>e.textContent.startsWith('Paid first-customer CAC')&&e.querySelector('strong')?.textContent===v),expectedCac);
  assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2026-11-23');assert.equal(await page.getByLabel('Custom end date',{exact:true}).inputValue(),'2026-11-29');
  assert.equal(await cardText(page,'POAS · profit return'),'—');assert.equal(await cardText(page,'Contribution after ads'),'—');
  await page.getByRole('navigation',{name:'Customer growth views'}).getByRole('button',{name:/^Conversion/}).click();
  assert.equal(await cardText(page,'Website sessions'),new Intl.NumberFormat('en-GB').format(week.analytics.sessions));
  assert.equal(await cardText(page,'Purchase conversion'),(week.analytics.purchasingSessions/week.analytics.sessions*100).toFixed(2)+'%');
  assert.equal(await cardText(page,'Checkout completion'),(week.analytics.purchasingSessions/week.analytics.checkoutSessions*100).toFixed(2)+'%');
  assert.equal(await cardText(page,'Product AOV'),'—');
  await page.getByRole('navigation',{name:'Customer growth views'}).getByRole('button',{name:/^Retention/}).click();
  assert.equal(await cardText(page,'New customers'),new Intl.NumberFormat('en-GB').format(week.customers.identifiedFirstOrders));
  assert.equal(await cardText(page,'Repeat orders'),new Intl.NumberFormat('en-GB').format(week.customers.identifiedRepeatOrders));
  assert.equal(await cardText(page,'Mature contribution recovery'),'—');
  assert.match(await page.locator('.owner-briefing').innerText(),/not the chance that a customer will buy again/);
  await navigate(page,'Cash Control');
  await page.waitForFunction(()=>document.querySelector('.nc-kpi strong')?.textContent==='£369,703.27');
  holdRange='2026-11-05';await custom(page,'2026-11-05','2026-11-09');
  await page.waitForFunction(()=>document.querySelector('.nc-kpi strong')?.textContent!=='£369,703.27');
  assert.notEqual(await cardText(page,'Operating cash generated','.nc-kpi'),'£24,199.40');
  while(!releaseHeld)await new Promise(r=>setTimeout(r,10));releaseHeld();holdRange=null;
  await page.waitForFunction(()=>[...document.querySelectorAll('.nc-kpi')].some(e=>e.textContent.startsWith('Operating cash generated')&&e.querySelector('strong')?.textContent==='-£2,900.39'));
  assert.equal(await cardText(page,'Profit (EBITDA)','.nc-kpi'),'—');
  errorRange='2026-11-10';await custom(page,'2026-11-10','2026-11-12');
  await page.waitForFunction(()=>[...document.querySelectorAll('.nc-kpi')].every(e=>e.querySelector('strong')?.textContent==='—'));
  assert.doesNotMatch(await page.locator('.nc-kpis').innerText(),/369,703|24,199|2,900/);await page.getByRole('alert').filter({hasText:'Observed activity could not be checked.'}).waitFor();
  errorRange=null;await page.getByRole('button',{name:'Retry observed activity',exact:true}).click();const recovered=money(aggregate('2026-11-10','2026-11-12').cash.closingBankPence);await page.waitForFunction(v=>document.querySelector('.nc-kpi strong')?.textContent===v,recovered);assert.equal(await page.getByRole('button',{name:'Retry observed activity',exact:true}).count(),0);
  assert(requests.some(r=>r.from==='2026-11-23'&&r.to==='2026-11-29'));assert(requests.some(r=>r.from==='2026-11-05'&&r.to==='2026-11-09'));
 });
 assert.deepEqual(forbiddenRequests,[]);
});
