import {HISTORY_EDITION} from '../src/lib/v11/history-supported.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,origin} from './cfo-comparison-browser-fixture.mjs';
import {actualCashBrowserData} from '../../../experiments/synthetic-company/history-cash-browser-data.mjs';
test('actual generated cross-month week populates Cash and shares selections across all five pages',{timeout:300000},async()=>{
const data=await actualCashBrowserData();
const result={fixture:'Actual generated two-year SQL ranges and compiler summaries; no external service requests',pages:[]};
const paths=[['/dashboard','Scout’s View'],['/profit-engine','Profit Engine'],['/new-marketing','Growth & Marketing'],['/new-cash-control','Cash Control'],['/plan','Plan']];
await fixture({viewport:{width:1440,height:1000},forbiddenRequests:[]},async(page,context)=>{
 await page.clock.setFixedTime(new Date('2026-11-29T10:00:00Z'));
 await context.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());assert.equal(req.method(),'GET');assert.equal(url.origin,origin);
  const from=url.searchParams.get('from'),to=url.searchParams.get('to');
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/history-reporting/months')return json(data.listing);
  if(url.pathname==='/api/history-reporting/range')return json(data.ranges.find(r=>r.scope.from===from&&r.scope.to===to)??{state:'unavailable'},data.ranges.some(r=>r.scope.from===from&&r.scope.to===to)?200:503);
  if(url.pathname==='/api/history-reporting')return json(data.monthly.find(r=>r.scope.from===from&&r.scope.to===to)??{state:'unavailable'});
  if(url.pathname==='/api/supplemental-reporting/plan-baseline')return json({contract:'reviewed-plan-supplements-v1',scope:{storeId:url.searchParams.get('storeId'),currency:url.searchParams.get('currency')},edition:HISTORY_EDITION,months:JSON.parse(url.searchParams.get('months')).map(selection=>({selection,result:{state:'unavailable'}}))});
  if(url.pathname==='/api/supplemental-reporting')return json(data.supplements.find(r=>r.scope.from===from&&r.scope.to===to&&r.kind===url.searchParams.get('kind'))??{state:'unavailable'});
  return json({state:'unavailable'},503);
 });
 await page.goto(origin+'/dashboard');
 const controls=()=>page.getByRole('region',{name:'Reporting controls',exact:true});
 const button=name=>controls().getByRole('button',{name,exact:true});
 await button('Custom').click();await page.getByLabel('Custom start date',{exact:true}).fill('2026-09-28');await page.getByLabel('Custom end date',{exact:true}).fill('2026-10-04');await page.getByRole('button',{name:'Apply dates',exact:true}).click();await button('Weekly').click();
 for(const [path,heading]of paths){
  if(path!=='/dashboard')await page.getByRole('link',{name:heading,exact:true}).first().click();
  await page.getByRole('heading',{name:heading,exact:true}).waitFor();await page.waitForLoadState('networkidle');
  assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2026-09-28');assert.equal(await page.getByLabel('Custom end date',{exact:true}).inputValue(),'2026-10-04');assert.equal(await button('Weekly').getAttribute('aria-pressed'),'true');
  if(path==='/profit-engine')await page.waitForFunction(()=>document.querySelector('[data-range-chart=weekly] table tbody tr')?.textContent.includes('2,115.62'));
  if(path==='/new-cash-control')await page.waitForFunction(()=>Array.from(document.querySelectorAll('.nc-kpi')).some(n=>n.textContent.includes('Bank cash at selected period end')&&n.querySelector('strong')?.textContent.includes('283,874')));
  const main=await page.locator('main').innerText();
  if(path==='/new-cash-control'){assert.match(main,/283,874/);assert.doesNotMatch(main,/Matching additional source records are not available/);if(process.env.NIGHT_SCOUT_SCREENSHOT_DIR)await page.screenshot({path:process.env.NIGHT_SCOUT_SCREENSHOT_DIR+'/weekly-cash-corrected.png',fullPage:false});assert.match(main,/28,923\.94/);}
  if(path==='/profit-engine'){assert.match(main,/14,058/);assert.match(main,/2,116/);assert.equal(await page.locator('[data-range-chart=weekly] table tbody tr').count(),1);}
  result.pages.push({path,heading,sharedWeek:true,cashNumbersVerified:path==='/new-cash-control',profitNumbersVerified:path==='/profit-engine'});
 }
 await page.reload();await page.waitForLoadState('networkidle');assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2026-09-28');assert.equal(await button('Weekly').getAttribute('aria-pressed'),'true');result.reloadRetainsSelection=true;
});
assert.equal(result.pages.length,5);assert.equal(result.reloadRetainsSelection,true);
});
