import {useRef} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'wouter';
import {AppLayout} from '@/components/layout/AppLayout';
import {GoogleAdsSettings} from '@/components/GoogleAdsSettings';
import {MetaSpendConnectionStatus} from '@/components/MetaSpendConnectionStatus';
import {ShopifyConnectionStatus} from '@/components/ShopifyConnectionStatus';
import {XeroMerchantEvidenceStatus} from '@/components/XeroMerchantEvidenceStatus';
import {XeroStagingDiscovery} from '@/components/XeroStagingDiscovery';
import {useAuth} from '@/lib/auth/AuthProvider';
import {fetchXeroMerchantReadiness} from '@/lib/xeroMerchantApi';
import {setupOverview} from '@/lib/setupOverview';
import './setup-pages.css';

export default function Settings(){
 const auth=useAuth(),connections=useRef<HTMLDetailsElement>(null);
 const storeId=auth.status==='ready'?auth.storeId:null;
 const status=useQuery({queryKey:['xero-merchant-readiness',storeId],queryFn:({signal})=>fetchXeroMerchantReadiness(storeId!,signal),enabled:!!storeId,retry:false,refetchOnWindowFocus:false});
 const overview=setupOverview(storeId,status.data??null,status.isPending,status.isError);
 const business=auth.stores.find(s=>s.id===storeId)?.name??'Your selected business';
 const openConnections=()=>{if(connections.current){connections.current.open=true;connections.current.querySelector('summary')?.focus();connections.current.scrollIntoView({block:'start',behavior:'smooth'});}};
 return <AppLayout showMonitoring={false}><div className="ns-setup" key={`${auth.userId}:${storeId}`}>
  <header className="ns-page-heading"><p className="ns-eyebrow">TOOLS & SETUP</p><h1>Settings</h1><p>Connect your data, review your Xero categories and set only the rules your business needs.</p><span>{business}</span></header>
  <section className={`ns-attention ns-attention-${overview.tone}`} aria-labelledby="setup-attention"><div><p className="ns-eyebrow">YOUR NEXT SETUP STEP</p><h2 id="setup-attention">{overview.title}</h2><p role="status">{overview.detail}</p></div><button type="button" onClick={openConnections}>Review connections →</button></section>
  <section aria-labelledby="business-setup"><h2 id="business-setup">Business setup</h2><p className="ns-muted">Open just the section you need. A connection, collected data and checked financial figures are different stages.</p>
   <details ref={connections} className="ns-disclosure" id="settings-connections"><summary><span><strong>Connections & account mapping</strong><small>Connection health, data coverage and Xero profit-and-loss categories</small></span><span className="ns-summary-status">Review saved records</span></summary><div className="ns-disclosure-body">
    <p>These records apply to {business}. A connected account does not mean the financial reports are complete or up to date.</p><ShopifyConnectionStatus/><XeroMerchantEvidenceStatus/>
    <section className="ns-inner-panel"><h3>Xero account mapping</h3><p>Place several Xero account codes into one Night Scout profit-and-loss line. Each account is counted once; bank and cash accounts stay separate.</p>{import.meta.env.VITE_XERO_SUMMARY_MAPPING_ENABLED==='true'?<Link href="/settings/xero/mapping" className="ns-link">Review Xero P&amp;L mapping →</Link>:<><p className="ns-availability">The mapping editor is not enabled here yet. Your existing mappings are preserved.</p><p>When available, drag accounts or select them and choose a category, review suggestions, then confirm a new dated version. Nothing is written back to Xero.</p></>}</section>
    <details className="ns-nested"><summary>Xero connection and discovery details</summary><XeroStagingDiscovery/></details>
    {import.meta.env.VITE_META_CONNECTION_UI_ENABLED==='true'?<MetaSpendConnectionStatus/>:<section className="ns-inner-panel"><h3>Meta</h3><p>Connection setup is not available here yet. No successful collection is assumed.</p></section>}<GoogleAdsSettings/>
   </div></details>
   <details className="ns-disclosure"><summary><span><strong>Business guardrails</strong><small>Optional limits for decisions you want to review</small></span><span className="ns-summary-status">Optional · not saved here</span></summary><div className="ns-disclosure-body"><h3>Use limits that fit your business</h3><p>Decide how much a first order may lose, how much sales should leave after direct costs and advertising (contribution), or how long you can wait for customer-acquisition costs to be covered (payback). These limits should fit your costs and cash position; there is no universal target.</p><p className="ns-availability">Saving business-wide guardrails is not available here yet. No default limits have been applied.</p><p>Assumptions entered in Plan remain scenario assumptions, not saved rules for the whole business.</p><Link href="/plan" className="ns-link">Open Plan →</Link></div></details>
   <details className="ns-disclosure"><summary><span><strong>Team & access</strong><small>Who can view this business and manage its setup</small></span><span className="ns-summary-status">Access management unavailable</span></summary><div className="ns-disclosure-body"><p>Access is checked through your signed-in membership. This screen does not grant access or establish an owner or administrator role.</p><p className="ns-availability">Team invitations and role changes are not available here yet. No invitation has been sent.</p></div></details>
   <details className="ns-disclosure"><summary><span><strong>Business details</strong><small>Name, reporting currency, timezone and calendar</small></span><span className="ns-summary-status">View reporting basis</span></summary><div className="ns-disclosure-body"><dl className="ns-definition-grid"><div><dt>Selected business</dt><dd>{business}</dd></div><div><dt>Current reporting basis</dt><dd>GBP · Europe/London</dd></div><div><dt>Reporting calendar</dt><dd>Calendar months; exact dates appear on each report.</dd></div></dl><p>Weekly recurring costs use the agreed calendar-day allocation where supported. A custom 4–4–5 accounting calendar is not configured here.</p><p className="ns-availability">Business profile, calendar, billing, export and disconnect changes are not available here.</p></div></details>
  </section>
  <aside className="ns-inner-panel ns-email-link"><div><h2>Email alerts & recipients</h2><p>Monitoring holds the choices for who receives which business updates and when.</p></div><Link href="/monitoring" className="ns-link">Open Monitoring →</Link></aside>
  <details className="ns-disclosure ns-evidence"><summary>Explore the Numbers · setup evidence and limitations</summary><div className="ns-disclosure-body"><p>The connection sections contain saved status, collection dates and source coverage. A successful collection does not verify every financial figure. The relevant financial page shows its exact period, formula and evidence.</p><p>No setting, mapping, invitation or notification is saved by merely opening this page.</p></div></details>
 </div></AppLayout>;
}
