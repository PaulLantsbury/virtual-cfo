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
const months=['2025-01-01','2025-02-01','2025-03-01'].map(reviewedBrowserMonth);
const store=months[0].month.selection.storeId;
const otherStore='d7500000-0000-4000-8000-000000000008';
const user={id:'60000000-0000-4000-8000-000000000001',email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},identities:[],created_at:'2026-09-08T00:00:00Z'};
const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'fictional-signature'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
const session={access_token:token,refresh_token:'fictional-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
const listing={contract:'history-availability-v2',verification:'sealed-candidates-only',requiresReadValidation:true,storeId:store,currency:'GBP',timezone:'Europe/London',edition:HISTORY_EDITION,anchor:'2024-11-01',months:months.map(({month:m})=>({from:m.selection.period.from,to:m.selection.period.to,snapshotId:m.selection.versionId,versionId:m.selection.versionId,versions:[{versionId:m.selection.versionId,status:'selected',kind:'base'}]}))};
async function fixture(options,run){
 const browser=await chromium.launch({headless:true,executablePath:process.env.NIGHT_SCOUT_CHROME_PATH});
 const context=await browser.newContext({viewport:options.viewport||{width:390,height:844}}),page=await context.newPage(),errors=[];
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

// Owner-approved compact controls replaced the old Month/Evidence-version
// pickers. Source versions remain exact API bindings, not user-facing choices.
const controls=page=>page.getByRole('region',{name:'Reporting controls',exact:true});
const period=(page,name)=>controls(page).getByRole('button',{name,exact:true});
async function selectMonth(page,from='2025-03-01',to='2025-03-31'){
 await controls(page).waitFor();await period(page,'Custom').click();
 await page.getByLabel('Custom start date',{exact:true}).fill(from);await page.getByLabel('Custom end date',{exact:true}).fill(to);
 await page.getByRole('button',{name:'Apply dates',exact:true}).click();await page.waitForLoadState('networkidle');
}
async function noVersionChoice(page){
 for(const control of await page.getByRole('combobox',{name:/evidence version/i}).all())assert.equal(await control.isVisible(),false,'Source versions are not user-facing choices');
}
const nav=page=>page.getByRole('navigation',{name:'Main navigation'});
const handoff=()=>new URLSearchParams({reviewStore:store,reviewFrom:'2025-03-01',reviewTo:'2025-03-31',reviewVersion:'version-2',compareFrom:'2025-02-01',compareTo:'2025-02-28',compareVersion:'version-1'});

test('DISPOSABLE: Marketing compact custom month binds its selected source and preserves legacy activity gaps',async()=>{
 const details=[];await fixture({legacy:true,details},async page=>{
  await page.goto(origin+'/new-marketing');await selectMonth(page);await noVersionChoice(page);
  await page.locator('.gm-tabs button').filter({hasText:'Retention'}).click();
  await page.getByText('Checked new and repeat revenue breakdown',{exact:true}).click();
  await page.getByText('Customer activity breakdown unavailable for this previously published summary.',{exact:false}).waitFor();
  assert.ok(details.some(r=>r.path==='/api/history-reporting'&&r.query.from==='2025-03-01'&&r.query.versionId==='version-2'));
  assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+1),'390px has no page overflow');
 });
});
test('DISPOSABLE: Plan failed constituent retains disabled workspace and recovers through its explicit retry',async()=>fixture({failSupplementOnce:'2025-02-01'},async page=>{
 await page.goto(origin+'/plan');await selectMonth(page);
 const retry=page.getByRole('button',{name:'Retry acquisition sources',exact:true});await retry.waitFor();
 assert.equal(await page.getByRole('spinbutton',{name:'Monthly profit target · EBITDA (your assumption)'}).isDisabled(),true);
 await retry.click();await page.getByText(/based on reviewed evidence 1 Jan 2025/).waitFor();
 assert.equal(await page.getByRole('checkbox',{name:'Bring existing customers back',exact:true}).isDisabled(),true);
 await noVersionChoice(page);
}));
test('DISPOSABLE: Plan preserves paid-first population and does not invent repeat or conversion inputs',async()=>fixture({},async page=>{
 await page.goto(origin+'/plan');await selectMonth(page);await page.getByText(/based on reviewed evidence 1 Jan 2025/).waitFor();
 assert.equal(await page.getByRole('checkbox',{name:'Bring existing customers back',exact:true}).isDisabled(),true);
 await page.getByText('Other orders include organic first, guest and unknown orders',{exact:false}).waitFor();
 assert.equal(await page.getByText('2.00% becomes',{exact:false}).count(),0);
 assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+1));
}));
test('DISPOSABLE: exact custom dates and display choices remain shared across all five pages and reload',async()=>fixture({viewport:{width:1440,height:1000}},async page=>{
 await page.goto(origin+'/profit-engine');await selectMonth(page);await period(page,'Per order').click();
 for(const name of ['Scout’s View','Growth & Marketing','Cash Control','Plan','Profit Engine']){
  await nav(page).getByRole('link',{name,exact:true}).click();await controls(page).waitFor();
  assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2025-03-01');
  assert.equal(await page.getByLabel('Custom end date',{exact:true}).inputValue(),'2025-03-31');
  assert.equal(await period(page,'Per order').getAttribute('aria-pressed'),'true');await noVersionChoice(page);
 }
 await page.reload();await controls(page).waitFor();assert.equal(await page.getByLabel('Custom start date',{exact:true}).inputValue(),'2025-03-01');
}));
test('DISPOSABLE: an exact-version response mismatch never becomes a supported Profit figure',async()=>fixture({wrongVersion:true},async page=>{
 await page.goto(origin+'/profit-engine');await selectMonth(page);
 await page.getByText('No example figures have been used to fill the gap.',{exact:false}).waitFor();
 assert.equal(await page.getByText('THE CFO VIEW · AWAITING FIGURES',{exact:true}).count(),1);
 assert.equal(await page.locator('.np-sample-unlinked').count(),0);await noVersionChoice(page);
}));
test('DISPOSABLE: switching companies cannot retain the original protected Plan result',async()=>fixture({secondStore:true},async page=>{
 await page.goto(origin+'/plan');await selectMonth(page);await page.getByText(/based on reviewed evidence 1 Jan 2025/).waitFor();
 await page.getByRole('combobox',{name:'Active store'}).selectOption(otherStore);
 await page.waitForLoadState('networkidle');assert.equal(await page.getByText(/based on reviewed evidence 1 Jan 2025/).count(),0);
 assert.equal(await page.getByRole('spinbutton',{name:'Monthly profit target · EBITDA (your assumption)'}).isDisabled(),true);
}));
test('DISPOSABLE: desktop Profit keeps details accessible without the removed headline jump button',async()=>fixture({viewport:{width:1440,height:1000}},async page=>{
 await page.goto(origin+'/profit-engine');await selectMonth(page);
 assert.equal(await page.getByRole('link',{name:'Explore the Numbers ↓',exact:true}).count(),0);
 await page.locator('#np-linked-evidence').waitFor({state:'attached'});
 assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+1));
}));
test('DISPOSABLE: Profit alias retains context and fragment while filtering inert release markers',async()=>fixture({},async page=>{
 const p=handoff();p.set('acceptance','release');await page.goto(origin+'/new-profit?'+p+'#np-linked-evidence');
 await page.waitForURL(url=>url.pathname==='/profit-engine');const url=new URL(page.url());
 assert.equal(url.hash,'#np-linked-evidence');assert.equal(url.searchParams.has('acceptance'),false);
 for(const [key,value]of handoff())assert.equal(url.searchParams.get(key),value);await noVersionChoice(page);
}));
test('DISPOSABLE: legacy Plan aliases keep their fixed destination precedence',async()=>fixture({},async page=>{
 for(const [alias,tab,legacy]of [['/opportunities','opportunities',null],['/scenario-lab','planner','1']]){
  const p=handoff();p.set('tab','wrong');p.set('legacy','0');p.set('acceptance','release');await page.goto(origin+alias+'?'+p+'#plan-evidence');
  await page.waitForURL(url=>url.pathname==='/plan');const url=new URL(page.url());
  assert.equal(url.searchParams.get('tab'),tab);assert.equal(url.searchParams.get('legacy'),legacy);assert.equal(url.searchParams.has('acceptance'),false);assert.equal(url.hash,'#plan-evidence');
  for(const [key,value]of handoff())assert.equal(url.searchParams.get(key),value);
 }
}));
test('DISPOSABLE: authenticated nonmember sees no protected reporting or substitute values on any page',async()=>{
 const requests=[];await fixture({nonMember:true,requests},async page=>{
  for(const path of ['/dashboard','/profit-engine?'+handoff(),'/new-marketing','/plan','/new-cash-control']){
   await page.goto(origin+path);await page.getByRole('heading',{name:'Your account is not linked to a store yet'}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Active store'}).count(),0);
  }
  assert.deepEqual(requests,[]);
 });
});
