/** Browser-memory only. Share identical concurrent reads, never retain a result.
 * Two active reads bound the combined load from charts/current/comparison hooks. */
export type ReviewedReadPriority='current'|'background';
type Job={priority:ReviewedReadPriority;key:string;credential:string;controller:AbortController;run:(signal:AbortSignal)=>Promise<unknown>;listeners:Set<{resolve:(value:any)=>void;reject:(error:unknown)=>void}>;started:boolean};
export function createReviewedReadQueue(limit=2){
 const jobs=new Map<string,Job>(),pending:Job[]=[];let active=0;
 const pump=()=>{
  while(active<limit&&pending.length){
   // Never interrupt active work; choose current figures before queued charts.
   const current=pending.findIndex(job=>job.priority==='current');
   const job=pending.splice(current<0?0:current,1)[0];if(!job.listeners.size)continue;
   job.started=true;active++;
   void Promise.resolve().then(()=>{job.controller.signal.throwIfAborted();return job.run(job.controller.signal);}).then(value=>{if(jobs.get(job.key)===job)jobs.delete(job.key);const listeners=[...job.listeners];let copies:unknown[];try{copies=listeners.map(()=>structuredClone(value));}catch{for(const listener of listeners)listener.reject(Error('The reporting response could not be shared safely.'));return;}listeners.forEach((listener,index)=>listener.resolve(copies[index]));},error=>{if(jobs.get(job.key)===job)jobs.delete(job.key);for(const listener of job.listeners)listener.reject(error);}).finally(()=>{job.listeners.clear();if(jobs.get(job.key)===job)jobs.delete(job.key);active--;pump();});
  }
 };
 return function read<T>(key:string,credential:string,signal:AbortSignal,run:(signal:AbortSignal)=>Promise<T>,priority:ReviewedReadPriority='current'):Promise<T>{
  signal.throwIfAborted();
  let job=jobs.get(key);
  // A refreshed/replaced session must never join an older credential's read.
  if(!job||job.credential!==credential||job.controller.signal.aborted){job={priority,key,credential,controller:new AbortController(),run,listeners:new Set(),started:false};jobs.set(key,job);pending.push(job);}
  // A selected figure joining a queued chart promotes the shared request.
  if(priority==='current')job.priority='current';
  const selected=job;
  return new Promise<T>((resolve,reject)=>{
   const finish=(callback:(value:any)=>void)=>(value:any)=>{signal.removeEventListener('abort',abort);callback(value);};
   const listener={resolve:finish(resolve),reject:finish(reject)};
   const abort=()=>{selected.listeners.delete(listener);signal.removeEventListener('abort',abort);reject(signal.reason??new DOMException('Cancelled','AbortError'));if(!selected.listeners.size){selected.controller.abort();if(jobs.get(key)===selected)jobs.delete(key);}};
   selected.listeners.add(listener);signal.addEventListener('abort',abort,{once:true});pump();
  });
 };
}
export const reviewedReadQueue=createReviewedReadQueue();
