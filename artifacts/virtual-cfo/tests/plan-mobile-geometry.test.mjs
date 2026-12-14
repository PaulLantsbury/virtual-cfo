import {planBrowserEnvelope,acquisitionBrowserResult} from './plan-baseline-browser.fixture.mjs';
// DISPOSABLE FIXTURES ONLY. Run against a loopback frontend built with
// VITE_SUPABASE_URL=https://night-scout-test.invalid and a fictional anon key.
// New isolated headless browser context; never attaches to a user's browser.
// Every non-loopback request is mocked or blocked; no provider/DB writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedBrowserMonth} from './reviewed-pages.test-fixture.ts';
import {HISTORY_EDITION} from '../src/lib/v11/history-supported.ts';
const origin=process.env.NIGHT_SCOUT_TEST_URL||'http://127.0.0.1:5187';
if(new URL(origin).hostname!=='127.0.0.1'||new URL(origin).protocol!=='http:')throw Error('Explicit HTTP loopback preview required');
const {chromium}=await import(process.env.NIGHT_SCOUT_PLAYWRIGHT_MODULE||'playwright');
const months=Array.from({length:17},(_,i)=>new Date(Date.UTC(2024,10+i,1)).toISOString().slice(0,10)).map(reviewedBrowserMonth);
const store=months[0].month.selection.storeId;
const otherStore='d7500000-0000-4000-8000-000000000008';
const user={id:'60000000-0000-4000-8000-000000000001',email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},identities:[],created_at:'2026-09-08T00:00:00Z'};
const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'fictional-signature'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
const session={access_token:token,refresh_token:'fictional-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
const listing={contract:'history-availability-v2',verification:'sealed-candidates-only',requiresReadValidation:true,storeId:store,currency:'GBP',timezone:'Europe/London',edition:HISTORY_EDITION,anchor:'2024-11-01',months:months.map(({month:m})=>({from:m.selection.period.from,to:m.selection.period.to,snapshotId:m.selection.versionId,versionId:m.selection.versionId,versions:[{versionId:m.selection.versionId,status:'selected',kind:'base'}]}))};
async function fixture(options,run){
 const browser=await chromium.launch({headless:true,executablePath:process.env.NIGHT_SCOUT_CHROME_PATH});
 const context=await browser.newContext({viewport:options.viewport||{width:390,height:844},hasTouch:options.viewport?.width===390}),page=await context.newPage(),errors=[];
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(url.origin===origin&&url.pathname.startsWith('/api/')){
   options.requests?.push(url.pathname); options.details?.push({path:url.pathname,query:Object.fromEntries(url.searchParams)});
   assert.equal(request.method(),'GET','Fixture backend accepts reads only');
   if(url.pathname==='/api/history-reporting/months')return json(url.searchParams.get('storeId')===store?listing:{...listing,storeId:otherStore,months:[]});
   if(url.pathname==='/api/supplemental-reporting/plan-baseline'){
    if(options.failSupplementOnce&&JSON.parse(url.searchParams.get('months')??'[]').some(m=>m.from===options.failSupplementOnce)){options.failSupplementOnce=null;return json({state:'unavailable'},503);}
    return json(planBrowserEnvelope(url,months,item=>acquisitionBrowserResult(item,options.legacy)));
   }
   if(url.pathname==='/api/history-reporting/range') { if(options.missingYear&&url.searchParams.get('from')==='2025-03-01')return json({state:'unavailable'},409); const versions=JSON.parse(url.searchParams.get('versions')); const entries=versions.map(v=>months.find(m=>m.month.selection.versionId===v.versionId)); if(entries.some(e=>!e))return json({state:'unavailable'},409); return json(rangeEnvelope(entries,url)); }
   const item=months.find(m=>m.month.selection.period.from===url.searchParams.get('from'));
   if(!item||url.searchParams.get('storeId')!==store||url.searchParams.get('versionId')!==item.month.selection.versionId)return json({state:'unavailable'},409);
   if(url.pathname==='/api/history-reporting')return json(options.wrongVersion?{...item.response,versionId:'unadvertised-version',snapshotId:'unadvertised-version'}:item.response);
   if(url.pathname==='/api/supplemental-reporting'){
    if(options.failSupplementOnce===item.month.selection.period.from){
     options.failSupplementOnce=null;
     return json({state:'unavailable'},503);
    }
    const payload=structuredClone(item.acquisition);if(options.legacy)delete payload.customerActivity;
    return json({contract:'reviewed-supplement-v1',state:'supported',kind:'acquisition',sourceBasis:'synthetic-local',snapshotId:'90000000-0000-4000-8000-000000000001',financialVersionId:item.month.selection.versionId,salesRevision:item.response.salesRevision,costRevision:item.response.costRevision,scope:payload.scope,observedAt:'2026-11-20T12:00:00Z',payload});
   }
   return json({error:'Unexpected fixture API'},404);
  }
  if(url.origin===origin){if(!['GET','HEAD'].includes(request.method()))return route.abort();return route.continue();}
  if(url.hostname!=='night-scout-test.invalid')return route.abort();
  if(url.pathname==='/auth/v1/token')return json(session);
  if(url.pathname==='/auth/v1/user')return json(user);
  if(url.pathname==='/rest/v1/store_memberships')return json(options.nonMember?[]:[{store_id:store,stores:{id:store,name:'DISPOSABLE BROWSER FIXTURE — NOT LIVE'}},...(options.secondStore?[{store_id:otherStore,stores:{id:otherStore,name:'SECOND DISPOSABLE FIXTURE — NOT LIVE'}}]:[])]);
  return route.abort();
 });
 try{
  await page.addInitScript(()=>sessionStorage.setItem('userPlan','pro'));
  await page.goto(origin+'/login');await page.getByLabel('Email address').fill(user.email);await page.getByLabel('Password',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();if(options.secondStore)await page.getByRole('button',{name:'DISPOSABLE BROWSER FIXTURE — NOT LIVE',exact:true}).click();if(options.nonMember)await page.getByRole('heading',{name:'Your account is not linked to a store yet'}).waitFor();else await page.getByRole('combobox',{name:'Active store'}).waitFor();
  await run(page,context);assert.deepEqual(errors,[]);
 }finally{await context.close();await browser.close();}
}


function rangeEnvelope(entries,url){
 const from=url.searchParams.get('from'),to=url.searchParams.get('to'),rangeId='c'.repeat(64),first=entries[0].month.selection;
 const sum=(key,prop)=>entries.reduce((n,e)=>n+e.response[key][prop],0);
 const sales={grossProductSales:sum('sales','grossProductSales'),discounts:sum('sales','discounts'),netProductSales:sum('sales','netProductSales'),netShipping:sum('sales','netShipping'),originalOrders:sum('sales','originalOrders'),aov:{value:null,reason:null},provenance:{storeId:store,currency:'GBP',from,to,coverageEvidence:`history-range:${rangeId}`}};
 const components=Object.fromEntries(['cogs','variableCosts','advertising','overheadIncludingDA','depreciationAmortisation'].map(k=>[k,sum('components',k)]));
 const grossProfit=sales.netProductSales-components.cogs, contributionBeforeMarketing=grossProfit+sales.netShipping-components.variableCosts,contribution=contributionBeforeMarketing-components.advertising,operatingProfit=contribution-components.overheadIncludingDA,ebitda=operatingProfit+components.depreciationAmortisation;
 return {state:'supported',contract:'history-range-v1',rangeId,scope:{storeId:store,currency:'GBP',timezone:'Europe/London',from,to}, versions:entries.map(({month:m,response:r})=>({...m.selection.period,versionId:m.selection.versionId,salesRevision:r.salesRevision,costRevision:r.costRevision})),monthlyResponses:entries.map(e=>e.response),metadata:{edition:first.edition,anchor:first.anchor,formulaVersion:entries[0].response.metadata.formulaVersion,sourceBasis:'synthetic-local',verification:'constituent-source-revisions',sourceAsOf:entries.map(e=>e.response.metadata.sourceAsOf).sort().at(-1),observedAt:'2026-11-20T12:00:00Z',allocationBasis:'actual-months',allocationMethod:'recurring-monthly-calendar-days-cumulative-half-away-v1'}, sales,components,profit:{state:'complete',grossProfit,contributionBeforeMarketing,contribution,operatingProfit,ebitda},allocation:{kind:'actual-months',methodVersion:'recurring-monthly-calendar-days-cumulative-half-away-v1',classificationPolicy:'uk-gifts-v2-monthly-payroll-recurring-v1',portions:[],datedAccrualOverheadIncludingDA:components.overheadIncludingDA,allocatedOverheadIncludingDA:components.overheadIncludingDA,timingAdjustmentToDatedAccrualEbitda:0}};
}

async function planPage(page){await page.goto(origin+'/plan');const c=page.getByRole('region',{name:'Reporting controls',exact:true});await c.waitFor();await c.getByRole('combobox',{name:'Reporting period',exact:true}).selectOption('custom');await c.getByRole('combobox',{name:'Reporting view',exact:true}).selectOption('monthly');await page.getByLabel('Custom start date',{exact:true}).fill('2026-03-01');await page.getByLabel('Custom end date',{exact:true}).fill('2026-03-31');await page.getByRole('button',{name:'Apply dates',exact:true}).click();await page.locator('.pw-priority').first().waitFor();await page.waitForTimeout(250);return c;}
import fs from 'node:fs';
for(const width of [360,390,1440])test(`populated Plan priorities and model remain readable at ${width}px`,async()=>fixture({viewport:{width,height:844}},async(page)=>{
 await planPage(page);await page.getByRole('button',{name:'Model this',exact:true}).first().click();await page.locator('#workspace-costs-number').fill('0.1');await page.locator('.pw-priority').first().scrollIntoViewIfNeeded();
 const geometry=await page.evaluate(()=>{const selectors=['.pw-page','.pw-grid','.pw-grid > .pw-box','#plan-model','.pw-priority'];const result={viewport:innerWidth,containers:[],text:[]};for(const selector of selectors)for(const el of document.querySelectorAll(selector)){const r=el.getBoundingClientRect();result.containers.push({selector,left:r.left,right:r.right,width:r.width,client:el.clientWidth,scroll:el.scrollWidth});}for(const el of document.querySelectorAll('.pw-priority h3,.pw-priority p,.pw-grid > .pw-box > p')){const range=document.createRange();range.selectNodeContents(el);for(const r of range.getClientRects())result.text.push({left:r.left,right:r.right,text:el.textContent.slice(0,80)});}return result;});
 if(process.env.GEOMETRY_DIR){fs.writeFileSync(`${process.env.GEOMETRY_DIR}/geometry-${width}.json`,JSON.stringify(geometry,null,2));await page.screenshot({path:`${process.env.GEOMETRY_DIR}/priority-${width}.png`,fullPage:false});}
 assert.ok(geometry.containers.every(r=>r.left>=-1&&r.right<=width+1),'Plan container clipped');assert.ok(geometry.containers.every(r=>r.scroll<=r.client+1),'Plan child is internally clipped');assert.ok(geometry.text.every(r=>r.left>=-1&&r.right<=width+1),'priority text clipped');
}));
