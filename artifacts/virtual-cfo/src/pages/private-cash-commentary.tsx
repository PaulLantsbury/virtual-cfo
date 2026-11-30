import {useState} from 'react';
import {AppLayout} from '@/components/layout/AppLayout';
import {useActiveStore} from '@/lib/auth/AuthProvider';
import {cashCauseLabels,privateCashMonth} from '@/lib/privateCashCommentary';
import {usePrivateCashCommentary} from '@/lib/usePrivateCashCommentary';
import './private-cash-commentary.css';
export default function PrivateCashCommentary(){
 const storeId=useActiveStore(),[month,setMonth]=useState('2026-10'),[choice,setChoice]=useState({storeId,month,ids:[] as string[]});
 const selected=choice.storeId===storeId&&choice.month===month?choice.ids:[];
 const scope=privateCashMonth(storeId,month),result=usePrivateCashCommentary(scope,selected);
 const choose=(id:string)=>setChoice({storeId,month,ids:selected.includes(id)?selected.filter(x=>x!==id):selected.length<2?[...selected,id]:selected});
 return <AppLayout showMonitoring={false}><main className="private-cash-preview">
  <header><p className="private-cash-eyebrow">NIGHT SCOUT · PRIVATE LOCAL PREVIEW</p><h1>Cash commentary review</h1><p>Application-written explanation from checked reporting records. This is not ChatGPT-written or approved customer advice.</p></header>
  <aside className="private-cash-notice"><strong>Private draft · not approved</strong><p>The normal Cash briefing stays unchanged. No model request, supplier action or payment is made here.</p></aside>
  <section className="private-cash-controls" aria-label="Private commentary selection"><label htmlFor="private-cash-month">Month</label><input id="private-cash-month" type="month" value={month} onChange={e=>{setMonth(e.target.value);setChoice({storeId,month:e.target.value,ids:[]});}}/><p>This first preview covers October 2026 compared with September 2026. Other months stay blank; no earlier paragraph is substituted.</p></section>
  {!result.windowOpen&&<p role="status">This temporary private review has ended. The draft is no longer displayed.</p>}
  {result.loading&&<p role="status">Checking the selected records…</p>}
  {!scope&&<p role="status">Choose a complete month.</p>}
  {result.error&&<section role="alert"><p>The private commentary is not available for this selection. The records or your access could not be checked; an earlier paragraph is not substituted.</p><button onClick={result.retry}>Check again</button></section>}
  {result.preview&&<>
   <section className="private-cash-draft" aria-labelledby="private-cash-draft-title"><h2 id="private-cash-draft-title">Application-written draft</h2><p data-testid="private-cash-paragraph">{result.preview.commentary.text}</p><p className="private-cash-caption">{result.preview.scope.from} to {result.preview.scope.to} · GBP · Historical records, not a current bank feed.</p></section>
   <fieldset className="private-cash-options"><legend>Possible explanations to include for review</legend><p>Optional: choose up to two. Each remains an unconfirmed possibility, not a cause established by the figures.</p>{result.preview.availableCauseIds.map(id=><label key={id}><input type="checkbox" checked={selected.includes(id)} disabled={selected.length>=2&&!selected.includes(id)} onChange={()=>choose(id)}/>{cashCauseLabels[id]}</label>)}{!result.preview.availableCauseIds.length&&<p>No compatible possible explanations are available.</p>}</fieldset>
   <p className="private-cash-caption">Still requires independent meaning and usefulness review. Nothing on this page authorises publication or a business action.</p>
  </>}
 </main></AppLayout>;
}
