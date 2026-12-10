import {Router,json,type IRouter,type ErrorRequestHandler} from 'express';
import {parseSummaryDirectory,parseSummaryHistory,parseSummaryView,validMappingScope,mappingUuid} from '../lib/xero-summary-mapping-wire.ts';
import {summaryMappingAdapter,type SummaryCommand} from '../lib/xero-summary-mapping-adapter.ts';
import type {MappingScope} from '../lib/xero-summary-mapping-adapter.ts';
import {readSummaryPnlEvidence,validSummaryReportScope} from '../lib/xero-summary-pnl-reader.ts';
export type SummaryMappingIdentity=Readonly<{userId:string}>;
export type XeroSummaryMappingDependencies={context?:(identity:SummaryMappingIdentity,storeId:string)=>Promise<unknown>;authenticate?:(authorization:string)=>Promise<SummaryMappingIdentity>;directory?:(identity:SummaryMappingIdentity,scope:MappingScope)=>Promise<unknown>;history?:(identity:SummaryMappingIdentity,scope:MappingScope)=>Promise<unknown>;confirm?:(identity:SummaryMappingIdentity,command:SummaryCommand)=>Promise<unknown>};
/** Dedicated disabled-default composition; database RPC remains authoritative for membership and owner checks. */
export function createXeroSummaryMappingRouter(deps:XeroSummaryMappingDependencies={}):IRouter{
 const router=Router();router.use('/summary-mapping',(_req,res,next)=>{res.set('Cache-Control','private, no-store');res.set('Vary','Authorization');res.set('Referrer-Policy','no-referrer');if(!deps.authenticate||!deps.directory||!deps.history||!deps.confirm){res.status(503).json({error:'Xero mapping unavailable'});return;}next();});
 router.use('/summary-mapping',json({limit:'64kb',strict:true,type:'application/json'}));
 const authenticate=async(value:unknown)=>{if(typeof value!=='string'||value.length>8192||!/^Bearer [^\s,]+$/i.test(value))return null;try{const id=await deps.authenticate!(value);return typeof id?.userId==='string'&&id.userId.length>0?id:null;}catch{return null;}};
 router.get('/summary-mapping/context',async(req,res)=>{const {storeId}=req.query;if(Object.keys(req.query).length!==1||!mappingUuid(storeId)){res.status(400).json({error:'Invalid mapping request'});return;}const identity=await authenticate(req.headers.authorization);if(!identity){res.status(401).json({error:'Mapping sign-in required'});return;}try{if(!deps.context)throw Error();const raw=await deps.context(identity,storeId);if(!raw||typeof raw!=='object'||!('connectionId' in raw)||!mappingUuid(raw.connectionId))throw Error();const value=parseSummaryDirectory(raw,{storeId,connectionId:raw.connectionId});if(!value)throw Error();res.json(value);}catch{res.status(503).json({error:'Xero mapping unavailable'});}});
 for(const operation of ['directory','history'] as const)router.get(`/summary-mapping/${operation}`,async(req,res)=>{
  const scope={...req.query};if(!validMappingScope(scope)){res.status(400).json({error:'Invalid mapping request'});return;}const identity=await authenticate(req.headers.authorization);if(!identity){res.status(401).json({error:'Mapping sign-in required'});return;}
  try{const raw=await deps[operation]!(identity,scope);const value=operation==='directory'?parseSummaryDirectory(raw,scope):parseSummaryHistory(raw,scope);if(!value)throw Error();res.json(value);}catch{res.status(503).json({error:'Xero mapping unavailable'});}
 });
 router.post('/summary-mapping/confirm',async(req,res)=>{
  if(!req.is('application/json')){res.status(415).json({error:'JSON request required'});return;}if(!summaryMappingAdapter.validCommand(req.body)){res.status(400).json({error:'Invalid mapping request'});return;}const command=req.body as SummaryCommand;const identity=await authenticate(req.headers.authorization);if(!identity){res.status(401).json({error:'Mapping sign-in required'});return;}
  try{const value=parseSummaryView(await deps.confirm!(identity,command),{storeId:command.storeId,connectionId:command.connectionId});if(!value)throw Error();res.json(value);}catch{res.status(503).json({error:'Mapping outcome requires review'});}
 });
 // Existing saved evidence has only legacy aggregates. Authenticate and verify membership through history,
 // then explicitly withhold the nine-leaf report. No provider fallback, capture or zero-filled report.
 router.get('/summary-mapping/report',async(req,res)=>{const scope={...req.query};if(!validSummaryReportScope(scope)){res.status(400).json({error:'Invalid report request'});return;}const identity=await authenticate(req.headers.authorization);if(!identity){res.status(401).json({error:'Mapping sign-in required'});return;}try{const history=parseSummaryHistory(await deps.history!(identity,{storeId:scope.storeId,connectionId:scope.connectionId}),{storeId:scope.storeId,connectionId:scope.connectionId});if(!history)throw Error();res.json(readSummaryPnlEvidence(scope,history,null));}catch{res.status(503).json({error:'Xero report unavailable'});}});
 const parserErrors:ErrorRequestHandler=(_err,_req,res,_next)=>{res.status(400).json({error:'Invalid mapping request'});};router.use(parserErrors);return router;
}
