import {useState} from 'react';
import {AppLayout} from '@/components/layout/AppLayout';
import {useAuth} from '@/lib/auth/AuthProvider';
import {privateCashMonth} from '@/lib/privateCashCommentary';
import {usePrivateCashSources} from '@/lib/usePrivateCashSources';
import {usePrivateCashCommentary,usePrivateCashGeneration} from '@/lib/usePrivateCashCommentary';
export default function PrivateCashCommentary(){
 const auth=useAuth(),[month,setMonth]=useState('2026-10');
 const enabled=import.meta.env.VITE_CASH_COMMENTARY_REVIEW_ENABLED==='true';
 const source=usePrivateCashSources(enabled,month),scope=privateCashMonth(auth.storeId??'',month);
 const result=usePrivateCashCommentary(scope,['supplierCredit'],{enabled,sourceReady:!!source.sources&&!source.loading,expectedSources:source.sources});
 const generation=usePrivateCashGeneration(scope,{enabled,sourceReady:!!source.sources&&!source.loading&&!!result.preview,expectedSources:source.sources},source.retry);
 return <AppLayout showMonitoring={false}><main style={{maxWidth:850,margin:'auto',padding:24}}><h1>Private Cash commentary review</h1><p>Application-written from checked synthetic records. The initial paragraph does not call ChatGPT. The separate button requests one unreviewed draft; it does not publish advice.</p><label>Month <input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><p>This bounded review covers October 2026 against September 2026.</p>{source.loading||result.loading?<p role="status">Checking the selected records…</p>:result.preview?<section aria-label="Application-written draft"><p>{result.preview.commentary.text}</p><p>Historical synthetic records · requires review · not published advice.</p></section>:<p role="status">The commentary is unavailable for this selection.</p>}<button disabled={!result.preview||generation.attempted||generation.loading} onClick={()=>void generation.generate()}>Generate private unaccepted draft</button>{generation.loading?<p role="status">Generating a draft; the checked application paragraph remains available.</p>:generation.preview?.commentary.author==='application-opening-chatgpt-draft-private-unaccepted'?<section aria-label="Private unaccepted draft"><h2>PRIVATE UNACCEPTED DRAFT</h2><p>{generation.preview.commentary.text}</p><p>Application-written factual opening; ChatGPT-written explanation and check. Automated checks do not establish correctness or usefulness. Independent human review of the whole paragraph is required before any adoption. Not published advice.</p></section>:generation.attempted?<p role="status">No generated draft is available. Keep the application-written paragraph. Do not retry an uncertain attempt.</p>:null}<button onClick={source.retry}>Recheck sources</button></main></AppLayout>;
}
