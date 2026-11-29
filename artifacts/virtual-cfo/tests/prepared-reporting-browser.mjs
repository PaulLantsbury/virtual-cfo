// Actual disposable two-year prepared data -> existing frontend page guards.
// Uses the existing isolated login harness; replaces every report route before
// the measured page navigation. No user browser, live database/provider calls,
// advertising/model requests or non-loopback API access.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fixture,origin} from './cfo-comparison-browser-fixture.mjs';
import {createHistoryRehearsal,importHistory} from '../../../experiments/synthetic-company/history-rehearsal.mjs';
import {createHistoryService} from '../../../experiments/synthetic-company/history-reader.mjs';
import {createSupplementalService} from '../../../experiments/synthetic-company/supplemental-reader.mjs';
import {refreshPreparedReporting} from '../../../experiments/synthetic-company/prepared-reporting-refresh.mjs';
import {compileSupplementalPlan} from '../../../experiments/synthetic-company/supplemental-plan.mjs';
import {generate} from '../../../experiments/synthetic-company/generator.mjs';
import {buildAcquisitionSource} from '../../../experiments/synthetic-company/acquisition-source.mjs';
import {validateCashPayload,validateAcquisitionPayload} from '../../../experiments/synthetic-company/supplemental-validators.mjs';
import {HISTORY_EDITION} from '../../../experiments/synthetic-company/history-context.mjs';
const clock=()=>new Date('2026-11-29T12:00:00.000Z'),token='Bearer fictional-browser';
const pages=[['/dashboard','Scout’s View'],['/profit-engine','Profit Engine'],['/new-marketing','Growth & Marketing'],['/new-cash-control','Cash Control'],['/plan','Plan']];
const rawSource=/\bFROM\s+finance_history_v2\.(events|orders|refunds|lines|returns)\b/i;
const controls=p=>p.getByRole('region',{name:'Reporting controls',exact:true});
const button=(p,name)=>controls(p).getByRole('button',{name,exact:true});
async function custom(page,from,to,view='Monthly'){
 await button(page,'Custom').click();await page.getByLabel('Custom start date',{exact:true}).fill(from);await page.getByLabel('Custom end date',{exact:true}).fill(to);await page.getByRole('button',{name:'Apply dates',exact:true}).click();await button(page,view).click();
}
async function ready(page,path,week=false){
 const values=week?{sales:'£14,058',profit:'£2,116',bank:'£283,874.48',cash:'-£28,923.94',plan:'£18,915',baseline:'1 Jul 2026'}:{sales:'£64,800',profit:'£10,592',bank:'£301,632.59',cash:'-£22,290.26',plan:'£25,575',baseline:'1 Aug 2026'};
 await page.waitForFunction(({path,v})=>{
  const main=document.querySelector('main');if(!main)return false;
  if(path==='/dashboard')return [...main.querySelectorAll('.sv-outcome')].some(e=>e.textContent.includes('Sales')&&e.querySelector('strong')?.textContent===v.sales)&&[...main.querySelectorAll('.sv-outcome')].some(e=>e.textContent.includes('EBITDA')&&e.querySelector('strong')?.textContent===v.profit);
  if(path==='/profit-engine')return [...main.querySelectorAll('.np-stat')].some(e=>e.textContent.startsWith('Sales')&&e.querySelector('strong')?.textContent===v.sales)&&[...main.querySelectorAll('.np-stat')].some(e=>e.textContent.startsWith('Profit (EBITDA)')&&e.querySelector('strong')?.textContent===v.profit);
  if(path==='/new-cash-control')return [...main.querySelectorAll('.nc-kpi')].some(e=>e.textContent.startsWith('Bank cash at selected period end')&&e.querySelector('strong')?.textContent===v.bank)&&[...main.querySelectorAll('.nc-kpi')].some(e=>e.textContent.startsWith('Operating cash generated')&&e.querySelector('strong')?.textContent===v.cash);
  if(path==='/new-marketing'){const cards=[...main.querySelectorAll('.gm-kpi')],paid=cards.find(e=>e.textContent.startsWith('Paid first-customer CAC')),poas=cards.find(e=>e.textContent.startsWith('POAS'));return !!paid&&!!poas&&(v.baseline==='1 Jul 2026'||/^£[0-9]/.test(paid.querySelector('strong')?.textContent??''))&&/[0-9]×$/.test(poas.querySelector('strong')?.textContent??'');}
  return !main.querySelector('.pv-baseline-pending')&&main.textContent.includes('based on reviewed evidence '+v.baseline)&&[...main.querySelectorAll('strong')].filter(e=>e.textContent===v.plan).length>=2&&[...main.querySelectorAll('select')].some(e=>[...e.options].some(o=>o.textContent==='Next 3 full months')&&!e.disabled);
 },{path,v:values},{timeout:15000});
 const text=await page.locator('main').innerText();
 assert.doesNotMatch(text,/status 50[034]|The selected evidence could not be checked|range source evidence did not pass|Unexpected fixture API|fictional internal body/i);
 if(path==='/plan')assert.equal(await page.getByRole('combobox',{name:'Plan ahead',exact:true}).isEnabled(),true);
 return values;
}

test('real prepared services populate all five pages with fresh monthly samples and a shared historical week',{timeout:300000},async()=>{
 const began=performance.now(),h=await createHistoryRehearsal({withLoadedJanuary:false,now:clock});
 const report={contract:'prepared-five-page-browser-acceptance-v1',source:'Actual generated two-year disposable database with canonical prepared publication',hostedTimingMeasured:false,apiSamples:[],pageSamples:[],weeklyPages:[],rawHistoryReads:0,unexpectedRequests:[]};
 try{
  await importHistory(h,{from:'2024-11-01',asOf:'2026-11-05'});
  const auth={auth:{getUser:async()=>({data:{user:{id:h.reviewerId,is_anonymous:false}}})}},identity={storeId:h.storeId,currency:'GBP'};
  const canonical=createHistoryService(h.db,auth,{now:clock}),listing=await canonical.available(identity,token),reports=[];
  assert.equal(listing.months.length,24);
  for(const m of listing.months)reports.push(await canonical.read({...identity,from:m.from,to:m.to},token,{edition:HISTORY_EDITION,versionId:m.versionId}));
  assert.ok(reports.every(r=>r.state==='supported'));
  const supplements=compileSupplementalPlan({financialReports:reports,cashFixture:generate({from:'2024-11-01',asOf:'2026-11-05'}),acquisitionSource:buildAcquisitionSource(generate({from:'2024-01-01',asOf:'2026-11-05'})),observedAt:clock().toISOString()},{includeEconomics:true,now:clock()});
  await h.db.exec(await readFile(new URL('../../../experiments/synthetic-company/supplemental-schema.sql',import.meta.url),'utf8'));
  for(const r of supplements.records)await h.db.query('INSERT INTO finance_review_supplement_v1.snapshots SELECT * FROM jsonb_populate_record(NULL::finance_review_supplement_v1.snapshots,$1::jsonb)',[JSON.stringify(r)]);
  assert.equal(supplements.records.length,48);
  await h.db.exec(await readFile(new URL('../../../experiments/synthetic-company/prepared-reporting-schema.sql',import.meta.url),'utf8'));
  const publication=await refreshPreparedReporting(h.db,identity,{now:clock});assert.equal(publication.state,'published');
  report.setupMs=Math.round(performance.now()-began);
  let sql=[];
  const observed={transaction:fn=>h.db.transaction(tx=>fn({exec:async(...a)=>{sql.push(a[0]);return tx.exec(...a);},query:async(...a)=>{sql.push(a[0]);return tx.query(...a);}}))};
  const fast=createHistoryService(observed,auth,{now:clock,preparedReporting:true});
  const supplemental=createSupplementalService(observed,auth,{now:clock,preparedReporting:true,validators:{cash:validateCashPayload,acquisition:validateAcquisitionPayload}});
  const forbiddenRequests=[];
  await fixture({viewport:{width:1440,height:1000},forbiddenRequests},async(page,context)=>{
   await page.clock.setFixedTime(clock());
   const pending=new Map();let requestId=0,lastReportActivity=performance.now();
   const settle=async()=>{const end=performance.now()+20000;while(pending.size||performance.now()-lastReportActivity<100){if(performance.now()>end)throw Error('Reporting requests did not settle: '+JSON.stringify([...pending.values()]));await new Promise(resolve=>setTimeout(resolve,20));}};
   // The harness supplies isolated fictional sign-in only; every subsequent
   // report is read freshly from the actual prepared services, never a DTO cache.
   await context.route('**/api/**',async route=>{
    const req=route.request(),u=new URL(req.url());assert.equal(req.method(),'GET');assert.equal(u.origin,origin);
    const start=performance.now(),q=u.searchParams,id=++requestId;pending.set(id,u.pathname);lastReportActivity=performance.now();
    const json=async(body,status=200)=>{
     const encoded=JSON.stringify(body);report.apiSamples.push({path:u.pathname,from:q.get('from'),to:q.get('to'),ms:Math.round((performance.now()-start)*10)/10,status,bytes:Buffer.byteLength(encoded)});
     try{return await route.fulfill({status,contentType:'application/json',headers:{'Cache-Control':'no-store'},body:encoded});}catch(e){if(page.isClosed()||/closed|canceled|cancelled|Invalid InterceptionId/i.test(e.message))return;throw e;}
    };
    try{
     const scope={storeId:q.get('storeId'),currency:q.get('currency'),from:q.get('from'),to:q.get('to')},selection={edition:q.get('edition'),versionId:q.get('versionId')};
     if(u.pathname==='/api/history-reporting/months')return await json(await fast.available({storeId:scope.storeId,currency:scope.currency},token));
     if(u.pathname==='/api/history-reporting/range')return await json(await fast.range(scope,token,{edition:q.get('edition'),versions:JSON.parse(q.get('versions'))}));
     if(u.pathname==='/api/history-reporting/analysis')return await json(await fast.analyze(scope,token,selection));
     if(u.pathname==='/api/history-reporting')return await json(await fast.read(scope,token,selection));
     if(u.pathname==='/api/supplemental-reporting/plan-baseline')return await json(await supplemental.readPlan({storeId:scope.storeId,currency:scope.currency},token,JSON.parse(q.get('months'))));
     if(u.pathname==='/api/supplemental-reporting')return await json(await supplemental.read(scope,token,selection,q.get('kind')));
     if(u.pathname==='/api/xero/cash-readiness')return await json({error:'Provider cash intentionally disabled in isolated synthetic acceptance'},503);
     report.unexpectedRequests.push(u.pathname);return await json({error:'Unexpected prepared browser request'},503);
    }catch(e){report.unexpectedRequests.push(u.pathname+': '+e.message);return await json({error:'Prepared fixture request failed'},503);}finally{pending.delete(id);lastReportActivity=performance.now();}
   });
   await page.goto(origin+'/dashboard');await controls(page).waitFor();await custom(page,'2026-10-01','2026-10-31');await ready(page,'/dashboard');await settle();
   sql=[];
   for(const [path,heading]of pages){
    for(let sample=0;sample<4;sample++){
     const start=performance.now(),apiStart=report.apiSamples.length;
     await page.goto(origin+path);await page.getByRole('heading',{name:heading,exact:true}).waitFor();
     await ready(page,path);const readyMs=Math.round((performance.now()-start)*10)/10;
     assert.equal(await button(page,'Custom').getAttribute('aria-pressed'),'true');assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2026-10-01');assert.equal(await page.getByLabel('Custom end date',{exact:true}).inputValue(),'2026-10-31');
     await settle();report.pageSamples.push({path,sample:sample===0?'first':'warm-'+sample,readyMs,settledMs:Math.round((performance.now()-start)*10)/10,requests:report.apiSamples.length-apiStart});console.log(JSON.stringify({phase:'monthly-page',...report.pageSamples.at(-1)}));
    }
   }
   await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Scout’s View',exact:true}).click();await custom(page,'2026-09-28','2026-10-04','Weekly');
   for(const [path,heading]of pages){
    const start=performance.now();
    if(path!=='/dashboard')await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:heading,exact:true}).click();
    await page.getByRole('heading',{name:heading,exact:true}).waitFor();await ready(page,path,true);
    assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2026-09-28');assert.equal(await page.getByLabel('Custom end date',{exact:true}).inputValue(),'2026-10-04');assert.equal(await button(page,'Weekly').getAttribute('aria-pressed'),'true');
    await settle();if(path==='/new-marketing')assert.equal(await page.locator('.gm-kpi').filter({hasText:'Paid first-customer CAC'}).locator('strong').innerText(),'—','Partial-week attribution stays unsupported rather than inventing a number');report.weeklyPages.push({path,readyAndSettledMs:Math.round((performance.now()-start)*10)/10,sharedWeek:true});
   }
   await page.reload();await ready(page,'/plan',true);assert.equal(await button(page,'Weekly').getAttribute('aria-pressed'),'true');report.reloadPreservesSharedWeek=true;
   // No scenario is saved; this is display/read-only acceptance.
   report.rawHistoryReads=sql.filter(s=>rawSource.test(s)).length;
   assert.equal(report.rawHistoryReads,0);assert.deepEqual(report.unexpectedRequests,[]);assert.deepEqual(forbiddenRequests,[]);
   if(process.env.NIGHT_SCOUT_SCREENSHOT_DIR){await mkdir(process.env.NIGHT_SCOUT_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:process.env.NIGHT_SCOUT_SCREENSHOT_DIR+'/prepared-real-plan-week.png',fullPage:false});}
  });
  report.totalMs=Math.round(performance.now()-began);
  report.pageSummary=pages.map(([path])=>{const samples=report.pageSamples.filter(r=>r.path===path).map(r=>r.readyMs),warm=samples.slice(1).sort((a,b)=>a-b);return {path,firstMs:samples[0],warmMedianMs:warm[1],warmMaxMs:Math.max(...warm)};});
  console.log(JSON.stringify(report));
  if(process.env.NIGHT_SCOUT_PREPARED_BROWSER_REPORT)await writeFile(process.env.NIGHT_SCOUT_PREPARED_BROWSER_REPORT,JSON.stringify(report,null,2)+'\n');
 }catch(error){report.failure={message:error.message,apiTail:report.apiSamples.slice(-12)};if(process.env.NIGHT_SCOUT_PREPARED_BROWSER_REPORT)await writeFile(process.env.NIGHT_SCOUT_PREPARED_BROWSER_REPORT,JSON.stringify(report,null,2)+'\n');throw error;}finally{await h.db.close();}
});
