import {useObservedSupplement} from '@/lib/useObservedSupplement';
import {cashSourceStatus} from '@/lib/cashSourceStatus';
import {missingFigureLabel} from '@/lib/reportingDisplayStatus';
import {ConnectedReportingControls} from '@/components/ConnectedReportingControls';
import {AppLayout} from '@/components/layout/AppLayout';
import {useReviewedCash} from '@/lib/useReviewedCash';
import {CashControlReview} from '@/components/CashControlReview';
import {useReviewedHistory} from '@/lib/useReviewedHistory';
import {CashControlXeroReadiness} from '@/components/CashControlXeroReadiness';
import './new-profit.css';
import './cash-demo.css';
import './new-cash-linked.css';

const missing=[
 ['Bank cash','Dated, unrestricted balances and confirmed included accounts.'],
 ['Operating cash generated','Complete stock, debtor, provider-settlement and supplier-credit movements.'],
 ['Cash generated less profit','A supported operating-cash reconciliation for the same period.'],
 ['Cash resilience','Dated bank cash and three complete reconciled months; a buffer alone is not evidence.'],
] as const;

/** Existing member-authorised evidence only. Profit is never substituted for cash. */
export default function NewCashLinked({onSample}:{onSample:()=>void}){
 const h=useReviewedHistory({handoffRole:'current'}),m=h.month,sources=useReviewedCash(h),observed=useObservedSupplement(h);
 const comparison=useReviewedHistory({handoffRole:'comparison',allowRollingComparison:true}),comparisonSources=useReviewedCash(comparison);
 const missingLabel=missingFigureLabel({loading:h.loading||h.loadingMonths||sources.loading,error:!!h.error||!!sources.error,hasMonth:!!m});
 return <AppLayout showMonitoring={false}><div className="cash-demo new-profit nc-linked">
  <header className="nc-header"><div><span className="nc-eyebrow">NIGHT SCOUT · CASH DECISIONS</span><h1>Cash Control</h1><p>Are sales and profit turning into cash—and what needs attention?</p></div></header>
  <div className="nc-notice"><div><strong>{sources.current||observed.current?'Checked synthetic cash records · selected period':missingLabel}</strong><p>{observed.current&&!sources.current?'Dated bank movements reconcile to the observed synthetic journal. Complete month costs and a profit-to-cash bridge are not established by this source.':'Missing figures show their source requirement. Closed-month cash requires matching financial and working-capital records.'} Historical synthetic cash is not a current bank feed.</p></div></div>
  <div className="nc-cash-controls"><ConnectedReportingControls history={h} comparison={comparison} presentation="dropdowns" monthLabel="Cash reporting period"/></div><a className="nc-evidence-link" href="#new-cash-numbers">Explore the Numbers ↗</a><p className="nc-note">Cash balances and movements stay in total pounds. No per-order cash ratio is applied.</p>
  {(h.loadingMonths||h.loading)&&<p role="status">Loading…</p>}
  {h.error&&<p role="alert">{h.error} <button onClick={h.retry}>Retry evidence check</button></p>}
  {observed.error&&<p role="alert">{observed.error} <button onClick={observed.retry}>Retry observed activity</button></p>}
  {sources.error&&<p role="alert">{sources.error} <button type="button" onClick={sources.retry}>Retry cash evidence</button></p>}
  {(comparison.error||comparisonSources.error)&&<p role="alert">Comparison evidence could not be checked. Supported current figures remain available. <button type="button" onClick={()=>{comparison.retry();comparisonSources.retry();}}>Retry comparison evidence</button></p>}
  {(sources.financialWindow.error||sources.supplementalWindow.error)&&<p role="status">{sources.financialWindow.error??sources.supplementalWindow.error} Selected-period figures remain independent. <button type="button" onClick={()=>{sources.financialWindow.retry();sources.supplementalWindow.retry();}}>Recheck monthly trend evidence</button></p>}
  <CashControlReview history={h} sources={sources} comparison={comparison} comparisonSources={comparisonSources} observed={observed.current} observedLoading={observed.loading}/>
  <section id="new-cash-numbers" className="nc-card"><h2>Explore the Numbers</h2><p>Selected business: {h.storeId}. GBP · Europe/London. Financial and cash evidence use separate readers and exact source versions. Closing bank cash is dated at the selected historical period end; it is not today’s bank balance.</p>{m&&<p>Profit evidence: {m.selection.period.from} – {m.selection.period.to}; version {m.evidence.versionId}; observed {m.evidence.observedAt}. EBITDA = contribution after marketing − overheads excluding depreciation/amortisation. Cost coverage: {m.evidence.costCoverage}. Canonical source revision check; no claim of a fresh bank feed.</p>}<div className="nc-table-scroll" tabIndex={0} aria-label="Scrollable cash source status"><table className="nc-table"><thead><tr><th>Figure</th><th>Status / missing evidence</th></tr></thead><tbody>{missing.map(([label,reason])=><tr key={label}><th>{label}</th><td >{cashSourceStatus(label,{matchedCash:!!sources.current,matchedMonths:sources.months.length,observed:observed.current?.scope??null,loadingWindow:sources.loadingWindow})??('— — '+reason)}</td></tr>)}</tbody></table></div><CashControlXeroReadiness/>{sources.current&&<p>Cash source revision: {sources.current.cash.sourceRevision}; mapping: {sources.current.cash.mappingVersion}; observed: {sources.current.cash.observedAt}. Bank payments retain actual dates.</p>}{observed.current&&<p>Observed generation: {observed.current.source.sourceGeneration}; through: {observed.current.source.throughDay}; observed: {observed.current.observedAt}. Complete financial costs are not asserted by this source.</p>}<button className="nc-badge" onClick={onSample}>Open cash design · fictional example</button><p>Sample charts and review drafts remain available explicitly for design review. They are not your business’s cash.</p></section>
 </div></AppLayout>;
}
