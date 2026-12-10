import type {MappingDirectory,MappingScope} from '../../../../experiments/xero/mapping-service-model.mjs';
import type {SummaryCommand,SummaryView} from '../../../../experiments/xero/summary-mapping-adapter.ts';
import type {SummaryPnlMapping} from '../../../api-server/src/lib/xero-summary-pnl-mapping.ts';
/** Trusted transport authenticates each request. No actor, role or tenant is accepted from the editor. */
export type MappingPort={directory(scope:MappingScope):Promise<MappingDirectory>;history(scope:MappingScope):Promise<readonly SummaryView[]>;confirm(command:SummaryCommand):Promise<SummaryView>};
export type JourneyState={directory:MappingDirectory|null;history:readonly SummaryView[];busy:boolean;error:string};
export function createMappingJourney(port:MappingPort){
 let generation=0;let state:JourneyState={directory:null,history:[],busy:false,error:''};const listeners=new Set<()=>void>();
 const emit=(next:JourneyState)=>{state=next;listeners.forEach(fn=>fn());};
 const scoped=(value:MappingScope,scope:MappingScope)=>value.storeId===scope.storeId&&value.connectionId===scope.connectionId;
 async function load(scope:MappingScope){const ticket=++generation;emit({directory:null,history:[],busy:true,error:''});try{
  const [directory,history]=await Promise.all([port.directory(scope),port.history(scope)]);if(ticket!==generation)return;
  if(!scoped(directory,scope)||history.some(v=>!scoped(v,scope)||v.tenantId!==directory.tenantId))throw Error('Mapping access unavailable');
  if((history.at(-1)?.mappingVersionId??null)!==directory.previousVersionId)throw Error('Xero mapping changed');
  emit({directory,history,busy:false,error:''});
 }catch(e){if(ticket===generation)emit({directory:null,history:[],busy:false,error:e instanceof Error?e.message:'Mapping unavailable'});}}
 async function confirm(summary:SummaryPnlMapping){const directory=state.directory;if(!directory||state.busy)throw Error('Mapping unavailable');const ticket=generation;emit({...state,busy:true,error:''});try{
  const value=await port.confirm({storeId:directory.storeId,connectionId:directory.connectionId,effectiveFrom:summary.effectiveFrom,mapping:{summary,directoryRevision:directory.revision,previousVersionId:directory.previousVersionId}});
  if(ticket!==generation)return;
  if(!scoped(value,directory)||value.tenantId!==directory.tenantId)throw Error('Mapping access unavailable');
  await load({storeId:directory.storeId,connectionId:directory.connectionId});
 }catch(e){if(ticket===generation)emit({...state,directory:null,busy:false,error:e instanceof Error?e.message:'Mapping outcome requires review'});}}
 return {load,confirm,getSnapshot:()=>state,subscribe:(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};},dispose:()=>{generation++;}};
}
