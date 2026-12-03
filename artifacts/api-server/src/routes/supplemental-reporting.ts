import {Router,type IRouter} from 'express';
import {validProfitScope} from '../../../../experiments/financial-v1/profit-reporting-service.mjs';
import {validObservedScope,publicObservedRange} from '../../../../experiments/synthetic-company/observed-supplement-reader.mjs';
type PlanMonth={from:string;to:string;versionId:string};
export interface SupplementalReportingService {
 read(scope:{storeId:string;currency:string;from:string;to:string},authorization:string,selection:{edition:string;versionId:string},kind:'cash'|'acquisition'):Promise<any>;
 readPlan?(scope:{storeId:string;currency:string},authorization:string,months:PlanMonth[]):Promise<any>;
 readObserved?(scope:{storeId:string;currency:string;from:string;to:string},authorization:string):Promise<any>;
}
const edition='synthetic-history-v2-2026-11';
const exact=(v:any,keys:string)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys;
const following=(day:string)=>new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10);
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
/** Optional read-only trusted service. No browser chooses database credentials, roles or source payloads. */
export function createSupplementalReportingRouter(service?:SupplementalReportingService):IRouter{
 const router=Router();router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.get('/observed',async(req,res)=>{
  const q=req.query,auth=req.headers.authorization;
  if(typeof auth!=='string'||auth.length>8192||!/^Bearer [^\s,]+$/i.test(auth)){res.status(401).json({error:'Sign-in required'});return;}
  if(!exact(q,'currency,from,storeId,to')||!validObservedScope(q)){res.status(400).json({error:'Choose exact observed dates'});return;}
  if(!service?.readObserved){res.status(503).json({error:'Observed reporting is not configured'});return;}
  try{
   const result=await service.readObserved(q as any,auth);
   if(result?.state==='supported'&&(result.contract!=='synthetic-observed-range-v1'||result.scope?.storeId!==q.storeId||result.scope?.from!==q.from||result.scope?.to!==q.to||result.scope?.currency!=='GBP'||result.scope?.timezone!=='Europe/London'))throw Error('Mismatched observed result');
   if(result?.state!=='supported'&&result?.state!=='unavailable')throw Error('Invalid observed result');
   res.status(200).json(publicObservedRange(result,q as any));
  }catch(e){const m=(e as Error)?.message??'';res.status(/sign.in/i.test(m)?401:/membership required/.test(m)?403:503).json({error:'Observed records could not be checked'});}
 });
 router.get('/plan-baseline',async(req,res)=>{
  if(!service?.readPlan){res.status(503).json({error:'Plan source checks are not configured'});return;}
  const auth=req.headers.authorization,q=req.query;
  if(typeof auth!=='string'||auth.length>8192||!/^Bearer [^\s,]+$/i.test(auth)){res.status(401).json({error:'Sign-in required'});return;}
  let months:PlanMonth[];
  try{
   if(!exact(q,'currency,edition,months,storeId')||q.edition!==edition||q.currency!=='GBP'||!uuid(q.storeId)||typeof q.months!=='string'||q.months.length>4096)throw Error('Invalid selection');
   months=JSON.parse(q.months);
   if(!Array.isArray(months)||months.length!==3||months.some((m,i)=>!exact(m,'from,to,versionId')||!uuid(m.versionId)||!validProfitScope({storeId:q.storeId,currency:q.currency,from:m.from,to:m.to})||i>0&&following(months[i-1].to)!==m.from))throw Error('Invalid months');
  }catch{res.status(400).json({error:'Choose exactly three consecutive complete months and their source versions'});return;}
  try{
   const result=await service.readPlan({storeId:q.storeId as string,currency:'GBP'},auth,months);
   if(!exact(result,'contract,edition,months,scope')||result.contract!=='reviewed-plan-supplements-v1'||result.edition!==edition||!exact(result.scope,'currency,storeId')||result.scope.storeId!==q.storeId||result.scope.currency!=='GBP'||!Array.isArray(result.months)||result.months.length!==3)throw Error('Mismatched result');
   const output=[];
   for(let i=0;i<3;i++){
    const entry=result.months[i],s=months[i],r=entry?.result;
    if(!exact(entry,'result,selection')||!exact(entry.selection,'from,to,versionId')||entry.selection.from!==s.from||entry.selection.to!==s.to||entry.selection.versionId!==s.versionId||r?.contract!=='reviewed-supplement-v1')throw Error('Mismatched month');
    if(r.state==='unavailable'){
     if(!exact(r,'contract,reason,state')||typeof r.reason!=='string')throw Error('Invalid unavailable result');
     output.push({selection:entry.selection,result:{state:'unavailable',contract:'reviewed-supplement-v1',reason:'Reviewed supplemental evidence is unavailable for this selection'}});
    }else{
     const keys='contract,costRevision,financialVersionId,kind,observedAt,payload,salesRevision,snapshotId,sourceBasis,state,scope'.split(',').sort().join(',');
     if(r.state!=='supported'||!exact(r,keys)||r.kind!=='acquisition'||r.sourceBasis!=='synthetic-local'||r.financialVersionId!==s.versionId||!exact(r.scope,'currency,from,storeId,timezone,to')||r.scope.storeId!==q.storeId||r.scope.currency!=='GBP'||r.scope.timezone!=='Europe/London'||r.scope.from!==s.from||r.scope.to!==s.to)throw Error('Mismatched source');
     output.push(entry);
    }
   }
   res.status(200).json({...result,months:output});
  }catch(e){const message=(e as Error)?.message??'';res.status(/sign.in/i.test(message)?401:/membership required/.test(message)?403:503).json({error:'Plan source checks are unavailable'});}
 });
 router.get('/',async(req,res)=>{
  if(!service){res.status(503).json({error:'Additional reviewed evidence is not configured'});return;}
  const auth=req.headers.authorization,q=req.query;
  if(typeof auth!=='string'||auth.length>8192||!/^Bearer [^\s,]+$/i.test(auth)){res.status(401).json({error:'Sign-in required'});return;}
  if(Object.keys(q).sort().join(',')!=='currency,edition,from,kind,storeId,to,versionId'||q.edition!==edition||q.currency!=='GBP'||!uuid(q.versionId)||!['cash','acquisition'].includes(q.kind as string)||!validProfitScope({storeId:q.storeId,currency:q.currency,from:q.from,to:q.to})){res.status(400).json({error:'Choose an exact reviewed month and evidence kind'});return;}
  try{
   const result=await service.read({storeId:q.storeId as string,currency:q.currency as string,from:q.from as string,to:q.to as string},auth,{edition,versionId:q.versionId as string},q.kind as 'cash'|'acquisition');
   if(result?.state==='supported'&&(result.contract!=='reviewed-supplement-v1'||result.kind!==q.kind||result.financialVersionId!==q.versionId||result.scope?.storeId!==q.storeId||result.scope?.currency!==q.currency||result.scope?.timezone!=='Europe/London'||result.scope?.from!==q.from||result.scope?.to!==q.to)){res.status(503).json({error:'Additional evidence does not match this selection'});return;}
   res.status(200).json(result);
  }catch(e){const message=(e as Error)?.message??'';res.status(/sign.in/i.test(message)?401:/membership required/.test(message)?403:503).json({error:'Additional reviewed evidence is unavailable'});}
 });return router;
}
