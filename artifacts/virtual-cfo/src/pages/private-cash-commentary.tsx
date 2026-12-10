import {useState} from 'react';
import {AppLayout} from '@/components/layout/AppLayout';
import {useAuth} from '@/lib/auth/AuthProvider';
import {privateCashMonth} from '@/lib/privateCashCommentary';
import {usePrivateCashSources} from '@/lib/usePrivateCashSources';
import {usePrivateCashCommentary} from '@/lib/usePrivateCashCommentary';
export default function PrivateCashCommentary(){
 const auth=useAuth(),[month,setMonth]=useState('2026-10');
 const enabled=import.meta.env.DEV&&import.meta.env.VITE_CASH_COMMENTARY_REVIEW_ENABLED==='true';
 const source=usePrivateCashSources(enabled,month),scope=privateCashMonth(auth.storeId??'',month);
 const result=usePrivateCashCommentary(scope,['supplierCredit'],{enabled,sourceReady:!!source.sources&&!source.loading,expectedSources:source.sources});
 return <AppLayout showMonitoring={false}><main style={{maxWidth:850,margin:'auto',padding:24}}><h1>Private Cash commentary review</h1><p>Application-written from checked synthetic records. This review does not publish advice or call ChatGPT.</p><label>Month <input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><p>This bounded review covers October 2026 against September 2026.</p>{source.loading||result.loading?<p role="status">Checking the selected records…</p>:result.preview?<section aria-label="Application-written draft"><p>{result.preview.commentary.text}</p><p>Historical synthetic records · requires review · not published advice.</p></section>:<p role="status">The commentary is unavailable for this selection.</p>}<button onClick={source.retry}>Recheck sources</button></main></AppLayout>;
}
