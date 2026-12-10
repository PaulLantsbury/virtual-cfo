import {Router,type IRouter} from 'express';
import type {CashInsightReportingService} from '../../../../experiments/synthetic-company/cash-insight-reporting.mjs';
export function createCashInsightPreviewRouter(service?:CashInsightReportingService):IRouter{
 const exact=(v:unknown,keys:string)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys;
 const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
 const causeIds=['stock','debtors','providerSettlements','supplierCredit','other'];
 const router=Router();router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 const handler:import('express').RequestHandler=async(req,res)=>{
  const generating=req.method==='POST';
  if(generating&&req.body&&Object.keys(req.body).length){res.status(400).json({error:'No source overrides accepted'});return;}
  if(!service){res.status(503).json({error:'Private Cash preview is not configured'});return;}
  const auth=req.headers.authorization,q=req.query;
  if(typeof auth!=='string'||auth.length>8192||!/^Bearer [^\s,]+$/i.test(auth)){res.status(401).json({error:'Sign-in required'});return;}
  let ids:string[]=[];
  try{
   if(!['currency,from,storeId,to','currency,from,possibleCauseIds,storeId,to'].includes(Object.keys(q).sort().join(','))||typeof q.storeId!=='string'||q.storeId!=='d7500000-0000-4000-8000-000000000009'||q.currency!=='GBP'||q.from!=='2026-10-01'||q.to!=='2026-10-31')throw Error();
   if(q.possibleCauseIds!==undefined){if(typeof q.possibleCauseIds!=='string'||q.possibleCauseIds.length>100)throw Error();ids=JSON.parse(q.possibleCauseIds);if(!Array.isArray(ids)||ids.length>2||ids.some(id=>typeof id!=='string'||!['stock','debtors','providerSettlements','supplierCredit','other'].includes(id))||new Set(ids).size!==ids.length)throw Error();}
  }catch{res.status(400).json({error:'Choose the supported closed October Cash period and optional checked explanations'});return;}
  try{
   const result=await service[generating?'generate':'read']({storeId:q.storeId as string,currency:'GBP',from:'2026-10-01',to:'2026-10-31'},auth,{possibleCauseIds:ids});
   if(result.state==='unavailable'){res.status(200).json({state:'unavailable',contract:'cash-insight-preview-v2',reason:'Checked Cash commentary is unavailable for this selection',canPublish:false});return;}
   if(!exact(result,'availableCauseIds,checkedAt,commentary,contract,expiresAt,scope,selectedCauseIds,sources,state,verification')||!exact(result.sources,'current,previous')||![result.sources.current,result.sources.previous].every(source=>exact(source,'cashSnapshotId,financialVersionId')&&uuid(source.financialVersionId)&&uuid(source.cashSnapshotId))||typeof result.expiresAt!=='string'||!Number.isFinite(Date.parse(result.expiresAt))||Date.parse(result.expiresAt)<=Date.now()||result.contract!=='cash-insight-preview-v2'||result.state!=='supported'||!exact(result.scope,'currency,from,storeId,timezone,to')||result.scope.storeId!==q.storeId||result.scope.currency!=='GBP'||result.scope.timezone!=='Europe/London'||result.scope.from!==q.from||result.scope.to!==q.to||result.verification!=='member-authorised-current-selected-read-snapshot'||typeof result.checkedAt!=='string'||!Number.isFinite(Date.parse(result.checkedAt))||!exact(result.commentary,'author,canPublish,status,text')||!(result.commentary.author==='application-rendered'&&result.commentary.status==='requires-human-review'||generating&&result.commentary.author==='application-opening-chatgpt-draft-private-unaccepted'&&result.commentary.status==='private-unaccepted')||result.commentary.canPublish!==false||typeof result.commentary.text!=='string'||result.commentary.text.length>4000||!Array.isArray(result.availableCauseIds)||result.availableCauseIds.length>5||result.availableCauseIds.some(id=>!causeIds.includes(id))||new Set(result.availableCauseIds).size!==result.availableCauseIds.length||!Array.isArray(result.selectedCauseIds)||JSON.stringify(result.selectedCauseIds)!==JSON.stringify(ids)||result.selectedCauseIds.some(id=>!result.availableCauseIds.includes(id)))throw Error();
   // Fresh exact public projection, including nested objects; no raw facts,
   // private binding, manifest, row body or operational pin reaches the browser.
   res.status(200).json({state:'supported',contract:'cash-insight-preview-v2',expiresAt:result.expiresAt,sources:{current:{financialVersionId:result.sources.current.financialVersionId,cashSnapshotId:result.sources.current.cashSnapshotId},previous:{financialVersionId:result.sources.previous.financialVersionId,cashSnapshotId:result.sources.previous.cashSnapshotId}},scope:{storeId:result.scope.storeId,currency:'GBP',from:result.scope.from,to:result.scope.to,timezone:'Europe/London'},verification:result.verification,checkedAt:result.checkedAt,availableCauseIds:[...result.availableCauseIds],selectedCauseIds:[...result.selectedCauseIds],commentary:{text:result.commentary.text,status:result.commentary.status,canPublish:false,author:result.commentary.author}});
  }catch(error){const message=(error as Error)?.message??'';res.status(/sign.in/i.test(message)?401:/membership required/.test(message)?403:503).json({error:'Private Cash preview checks are unavailable'});}
 };router.get('/',handler);router.post('/generate',handler);return router;
}
