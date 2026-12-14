import {useProfitMatchedYear} from '../lib/useProfitMatchedYear';
import { useActiveStore, useAuth } from '../lib/auth/AuthProvider';
import { profitOverheadRateEffect, profitReportingComparisonScale } from '@/lib/profitComparison';
import { useEffect, useRef } from 'react';
import { useReviewedHistory } from '../lib/useReviewedHistory';
import { reportingRangeLabel, requestedReportingRange } from '../lib/reportingRange';
import { reportingComparisonRange } from '../lib/reportingComparisonRange';
import { reportingRangeSources } from '../lib/reportingRangeSources';
import { ProfitChangeBridge } from './ProfitChangeBridge';
import { ProfitMarginComparisonBars } from './ProfitMarginComparisonBars';
import './profit-engine-redesign.css';
import { NewProfitMonthlyTrend } from './NewProfitMonthlyTrend';
import { newProfitMonthRatios } from '../lib/newProfitMonthlyTrend';
import { AppLayout } from './layout/AppLayout';
import { ConnectedReportingControls } from './ConnectedReportingControls';
import { newProfitLiveTotals, newProfitLinkedAmounts, NEW_PROFIT_UNLINKED } from '../lib/newProfitLiveModel';
import { type ProfitKey, type ProfitTotals } from '../lib/newProfitPreview';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { buildProfitEngineActions, type ProfitEngineAction } from './profitEngineActionModel';
import { formatProfitPeriod } from './profitEngineDisplay';

const money = (v:number|null,perOrder=false,loading=false)=>v===null||!Number.isFinite(v)?loading?'Loading…':'—':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:perOrder?2:0,minimumFractionDigits:perOrder?2:0}).format(v/100);
const signed = (v:number|null,perOrder=false,loading=false)=>v===null?money(v,perOrder,loading):(v>0?'+':v<0?'−':'')+money(Math.abs(v),perOrder);
const moneyPrecise = (v:number)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:2,maximumFractionDigits:2}).format(v/100);
const pct=(v:number|null,loading=false)=>v===null?loading?'Loading…':'—':(v*100).toFixed(1)+'%';
const rows:[string,ProfitKey][]=[['Gross product sales','gross'],['Product discounts','discounts'],['Refunds / sales reversals','reversals'],['Net product sales','sales'],['Product costs','cogs'],['Gross profit','grossProfit'],['Net shipping revenue','shipping'],['Variable operating costs','variable'],['Advertising','advertising'],['Contribution after marketing','contribution'],['Overheads excluding D&A','cashOverheads'],['Profit (EBITDA)','ebitda'],['Depreciation & amortisation','da'],['Operating profit','operatingProfit']];
const actionTitle=(action:ProfitEngineAction)=>action.key==='gross-margin'?'recover gross margin toward the comparison level':action.key==='order-cost'?'bring order-driven costs toward the comparison rate':'bring running costs closer to their comparison share of revenue';
const summaryText=(current:ProfitTotals|null,previous:ProfitTotals|null,scale:number|null,actions:ProfitEngineAction[],currentPeriod:string,comparisonLabel:string)=>{
 if(!current||!previous||scale===null||current.orders<=0||previous.orders<=0)return 'I can’t compare this period yet because complete, checked figures for both periods are not available. The available current-period figures are shown below; no saving estimate is shown without a checked comparison.';
 const profitChange=current.ebitda-previous.ebitda*scale;
 const currentMargin=current.sales>0?current.grossProfit/current.sales:null;
 const previousMargin=previous.sales>0?previous.grossProfit/previous.sales:null;
 const marginPoints=currentMargin===null||previousMargin===null?null:(currentMargin-previousMargin)*100;
 const marginLine=marginPoints===null?'Gross margin is not available for both periods.':Math.abs(marginPoints)<0.05?`Gross margin is broadly steady at ${pct(currentMargin)}.`:`Gross margin ${marginPoints>0?'improved':'fell'} ${Math.abs(marginPoints).toFixed(1)} percentage points to ${pct(currentMargin)}.`;
 const lead=profitChange>0?'Profit (EBITDA) improved':profitChange<0?'Profit (EBITDA) fell':'Profit (EBITDA) was unchanged';
 const opportunity=actions[0]?` The clearest conditional opportunity is to ${actionTitle(actions[0])}, worth up to ${moneyPrecise(actions[0].impactPence)} EBITDA over ${currentPeriod}, if the comparison benchmark is achievable.`:' No positive, comparison-based EBITDA opportunity was identified in the checked cost rates.';
 return `${lead} by ${moneyPrecise(Math.abs(profitChange))} versus ${comparisonLabel}. ${marginLine}${opportunity}`;
};
/** All displayed figures come from the checked, membership-limited report readers. */
type NewProfitLiveProps = {showSample:()=>void;renderSankey:(values:ProfitTotals,perOrder:boolean)=>ReactNode};
export function NewProfitLive(props:NewProfitLiveProps){
 const {userId}=useAuth(),storeId=useActiveStore();
 // Choice/default refs belong to one authenticated company scope. A scope change
 // unmounts that body; changing dates or a comparison within it does not.
 return <ScopedNewProfitLive key={JSON.stringify([userId,storeId])} {...props}/>;
}
function ScopedNewProfitLive({showSample,renderSankey}:NewProfitLiveProps){
 const h=useReviewedHistory({handoffRole:'current'});
 const comparison=useReviewedHistory({handoffRole:'comparison',allowRollingComparison:true});
 const matchedYear=useProfitMatchedYear(h);
 const yearTotals=newProfitLiveTotals(matchedYear.month),yearRatios=newProfitMonthRatios(matchedYear.month);
 const initializedPeriod=useRef(false);
 const autoCompareKey=useRef('');
 const rollingFallbackKey=useRef('');
 const manualCompare=useRef(h.reporting.comparisonMonthTouched);
 const perOrder=h.reporting.selection.perOrder;
 const t=newProfitLiveTotals(h.month),linked=newProfitLinkedAmounts(h.month),unit=perOrder?' / original order':'';
 const currentLoading=h.loading||h.loadingMonths,comparisonLoading=comparison.loading||comparison.loadingMonths;
 const missingLabel=currentLoading?'Loading…':h.error?'Data unavailable':h.month?'Missing source':'Choose a period';
 const get=(key:ProfitKey)=>linked[key]===null?null:perOrder?(linked.orders!==null&&linked.orders>0?linked[key]!/linked.orders:null):linked[key];
 const selectedRange=requestedReportingRange(h.reporting.selection);
 const compareRange=comparison.requestedRange;
 const compareScale=profitReportingComparisonScale(h.reporting.selection,selectedRange,compareRange);
 const partialMonthlyRolling=h.reporting.selection.comparison==='rolling'&&h.reporting.selection.view==='monthly'&&!!selectedRange&&!!compareRange&&compareScale===null;
 const currentPeriod=h.month?.selection.period;
 const compareAllowed=compareScale!==null&&!!h.month&&!!currentPeriod&&!!comparison.month&&comparison.selection.period.to<currentPeriod.to&&comparison.selection.storeId===h.storeId&&comparison.selection.edition===h.month.selection.edition;
 const currentTotals=newProfitLiveTotals(h.month),previousRaw=newProfitLiveTotals(compareAllowed?comparison.month:null);
 const compareValue=(key:ProfitKey)=>previousRaw===null||compareScale===null?null:perOrder?(previousRaw.orders>0?previousRaw[key]/previousRaw.orders:null):previousRaw[key]*compareScale;
 const comparisonCaption=compareAllowed?comparison.reporting.selection.comparison==='rolling'?(h.reporting.selection.view==='weekly'?'the previous twelve-week average':'the previous three-month average'):comparison.reporting.selection.comparison==='last-year'?'the same period last year':'the earlier period':'No checked comparison';
 const comparisonDates=compareAllowed&&compareRange?formatProfitPeriod(compareRange.from,compareRange.to):'';
 const ratios=newProfitMonthRatios(h.month),priorRatios=newProfitMonthRatios(compareAllowed?comparison.month:null);
 const comparisonLabel=comparisonCaption==='No checked comparison'?comparisonCaption:comparisonCaption+(comparisonDates?' ('+comparisonDates+')':'');
 const currentPeriodLabel=h.month?formatProfitPeriod(h.selection.period.from,h.selection.period.to):reportingRangeLabel(h.reporting.selection);
 const actions=compareAllowed?buildProfitEngineActions(currentTotals,previousRaw):[];
 const overviewCopy=partialMonthlyRolling?'A three-month average needs complete calendar months. Choose complete months or another comparison to see what changed. The current-period figures remain below.':summaryText(currentTotals,compareAllowed?previousRaw:null,compareScale,actions,currentPeriodLabel,comparisonLabel);
 const openSource=(key:ProfitKey)=>{const details=document.getElementById('np-profit-breakdown');const row=document.getElementById('np-row-'+key);if(details instanceof HTMLDetailsElement){details.open=true;requestAnimationFrame(()=>row?.scrollIntoView({block:'center',behavior:'smooth'}));}};
 const monthOptions=h.months.filter(m=>!selectedRange||m.to<selectedRange.from).map(m=>({from:m.from,label:new Date(m.from+'T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}));

 // First-use page default; saved user choices are never overwritten.
 useEffect(()=>{
  if(initializedPeriod.current)return;
  initializedPeriod.current=true;
  if(!h.reporting.hasPreference)h.reporting.setAutomaticSelection({period:'last-month',view:'monthly'});
 },[h.reporting.hasPreference,h.reporting.setAutomaticSelection]);

 // Prefer the same period last year when its complete source months exist; otherwise
 // select the agreed three-month / twelve-week reference, if the user has not chosen one.
 useEffect(()=>{
  if(manualCompare.current||h.loadingMonths||!h.months.length)return;
  const current=requestedReportingRange(h.reporting.selection);
  if(!current)return;
  const key=String(h.reporting.selection.period)+':'+h.reporting.selection.view+':'+current.from+':'+current.to;
  if(autoCompareKey.current===key)return;
  if(rollingFallbackKey.current===key){autoCompareKey.current=key;h.reporting.setAutomaticSelection({comparison:'rolling'});return;}
  const prior=reportingComparisonRange({...h.reporting.selection,comparison:'last-year'});
  const priorAvailable=!!prior&&!!reportingRangeSources(h.months,prior);
  autoCompareKey.current=key;
  h.reporting.setAutomaticSelection({comparison:priorAvailable?'last-year':'rolling'});
 },[h.loadingMonths,h.months,h.reporting.selection,h.reporting.setAutomaticSelection]);

 // If a prior-year read exists but its profit costs are incomplete, use the rolling
 // reference automatically; explicit user selections remain untouched.
 useEffect(()=>{
  if(manualCompare.current||h.reporting.selection.comparison!=='last-year'||comparison.loading||comparison.loadingMonths)return;
  if(!comparison.month||!newProfitLiveTotals(comparison.month)){
   const current=requestedReportingRange(h.reporting.selection);
   const key=current?String(h.reporting.selection.period)+':'+h.reporting.selection.view+':'+current.from+':'+current.to:'';
   rollingFallbackKey.current=key;
   autoCompareKey.current='';
   h.reporting.setAutomaticSelection({comparison:'rolling'});
  }
 },[comparison.loading,comparison.loadingMonths,comparison.month,h.reporting.selection,h.reporting.setAutomaticSelection]);

 const reportContext=reportingRangeLabel(h.reporting.selection);
 const dateHeading=h.month?formatProfitPeriod(h.selection.period.from,h.selection.period.to):reportContext;
 return <AppLayout showMonitoring={false}><div className="new-profit np-connected np-profit-redesign">
  <header className="np-header"><div><div className="np-eyebrow">NIGHT SCOUT · FINANCIAL DECISIONS</div><h1>Profit Engine</h1><p>Where your profit is going. Why. What to do next.</p></div><span className="np-preview">{h.month?'Checked reporting figures':'Awaiting checked figures'}</span></header>
  <div className="np-notice"><p><strong>Figures are linked to checked reporting data.</strong> Missing amounts stay unavailable; examples never replace missing source figures. Profit is not the same as cash in the bank.</p></div>
  <ConnectedReportingControls history={h} comparison={comparison} monthLabel="Profit reporting period" comparisonLabel="Profit comparison month" presentation="dropdowns" onComparisonChange={()=>{manualCompare.current=true;}}/>
  {currentLoading&&<p role="status">Loading… Checking the selected financial figures.</p>}{h.error&&<p role="alert">{h.error} <button type="button" onClick={h.retry}>Retry financial figures</button></p>}
  {comparisonLoading&&h.reporting.selection.comparison!=='none'&&<p role="status">Loading… Checking the comparison figures.</p>}{comparison.error&&h.reporting.selection.comparison!=='none'&&<p role="alert">Comparison: {comparison.error} A dash does not mean zero. <button type="button" onClick={comparison.retry}>Retry comparison</button></p>}
  <p className="np-period-caption">{h.month?currentPeriodLabel+' · '+h.month.originalOrders.toLocaleString()+' original orders · GBP · Europe/London':currentLoading?'Loading…':'— · Checked figures are not available for the selected period.'}{compareAllowed&&<span> · Compared with {comparisonLabel}</span>}</p>
  <section className="np-section np-overview"><div className="np-section-title"><span>01</span><div><p>YOUR FINANCIAL POSITION</p><h2>At a glance</h2></div></div>
   <div className="np-stats">{([['Sales','sales','Net product sales'],['Gross profit','grossProfit','After product costs'],['Contribution','contribution','After advertising'],['Running costs','cashOverheads','Excluding D&A'],['Profit (EBITDA)','ebitda','Before interest, tax and D&A']] as [string,ProfitKey,string][]).map(([label,key,detail])=>{
    const current=get(key),previous=compareValue(key),movement=current===null||previous===null?null:current-previous;
    const rate=key==='sales'?ratios.retainedSalesRate:key==='grossProfit'?ratios.grossMargin:key==='contribution'?ratios.contributionMargin:key==='cashOverheads'?ratios.overheadRatio:ratios.ebitdaMargin;
    const previousRate=key==='sales'?priorRatios.retainedSalesRate:key==='grossProfit'?priorRatios.grossMargin:key==='contribution'?priorRatios.contributionMargin:key==='cashOverheads'?priorRatios.overheadRatio:priorRatios.ebitdaMargin;
    const overheadEffect=currentTotals&&previousRaw&&key==='cashOverheads'?profitOverheadRateEffect(currentTotals,previousRaw,perOrder):null;
    const statusValue=key==='cashOverheads'?overheadEffect:movement;
    const statusEnabled=key==='grossProfit'||key==='contribution'||key==='ebitda'||key==='cashOverheads';
    const tone=!statusEnabled||statusValue===null?'neutral':statusValue>0?'good':statusValue<0?'bad':'neutral';
    const comparisonLine=compareAllowed&&movement!==null?key==='cashOverheads'?`${money(previous,perOrder,comparisonLoading)} comparison · ${overheadEffect===null?'rate not assessed':signed(overheadEffect,perOrder)+' rate effect at current revenue'}`:`vs ${money(previous,perOrder,comparisonLoading)} · ${signed(movement,perOrder)}`:pct(rate,currentLoading)+' '+(key==='sales'?'of gross sales retained':key==='cashOverheads'?'of sales':'margin');
    return <article className={'np-stat '+(key==='ebitda'?'np-stat-focus':'')} key={key}><a className="np-stat-source" href="#np-profit-breakdown" onClick={event=>{event.preventDefault();openSource(key);}}>{label}{unit}</a><strong>{money(current,perOrder,currentLoading)}</strong><p className={`np-stat-compare ${tone}`}>{comparisonLine}</p><small>{detail}{compareAllowed&&previousRate!==null&&rate!==null?' · '+(rate*100).toFixed(1)+'% vs '+(previousRate*100).toFixed(1)+'%':''}</small><div className="np-stat-secondary">{perOrder?'Period total: '+money(linked[key],false,currentLoading):'Per original order: '+money(linked[key]!==null&&linked.orders!==null&&linked.orders>0?linked[key]!/linked.orders:null,true,currentLoading)}</div></article>;
   })}</div>
   <div className="np-scout-says"><span className="np-eyebrow">NIGHT SCOUT SAYS</span><p>{overviewCopy}</p></div>
  </section>
  <section className="np-section np-bridge-section"><div className="np-section-title"><span>02</span><div><p>EXPLAIN THE MOVEMENT</p><h2>What changed and what looks different?</h2></div></div>
   <ProfitChangeBridge current={currentTotals} comparison={compareAllowed?previousRaw:null} perOrder={perOrder} comparisonScale={compareScale??0} currentLabel={dateHeading} comparisonLabel={comparisonLabel} onOpenSource={openSource}/>
  </section>
  <section className="np-section np-opportunities"><div className="np-section-title"><span>03</span><div><p>FROM INSIGHT TO ACTION</p><h2>Where to focus next</h2></div></div>
   {compareAllowed&&currentTotals&&previousRaw?<div className="np-action-grid">
    {actions.length?actions.map((action,index)=><article className="np-action-card" key={action.key}>
     <span className="np-eyebrow">PRIORITY {index+1} · CONDITIONAL</span>
     <h3>{action.key==='gross-margin'?'Recover gross margin towards the comparison benchmark':action.key==='order-cost'?'Review the extra cost to handle each order':'Review the running-cost share of revenue'}</h3>
     <p>{action.key==='gross-margin'?`Gross margin is ${(action.currentRate*100).toFixed(1)}%, compared with ${(action.comparisonRate*100).toFixed(1)}%. The scenario restores ${(Math.min(1,Math.max(0,(action.targetRate-action.currentRate)*100))).toFixed(1)} percentage point${Math.abs((action.targetRate-action.currentRate)*100-1)<0.05?'':'s'} towards that benchmark.`:action.key==='order-cost'?`Order-driven costs are ${money(action.currentRate,true)} per order, compared with ${money(action.comparisonRate,true)}.`:`Overheads excluding D&A are ${(action.currentRate*100).toFixed(1)}% of revenue, compared with ${(action.comparisonRate*100).toFixed(1)}%.`}</p>
     <strong className="np-action-impact">Up to {moneyPrecise(action.impactPence)} EBITDA over {currentPeriodLabel}</strong>
     {perOrder&&<small className="np-action-secondary">Equivalent to {moneyPrecise(action.impactPerOrderPence)} per original order.</small>}
     <small>{action.key==='gross-margin'?'Assumes current net product sales hold. This is one combined gross-margin scenario covering product cost, discount and mix effects; no separate product-cost saving is added.':action.key==='order-cost'?'At current order volume if the comparison cost per order is achievable; orders, service levels and other costs are held unchanged.':'At current revenue if the comparison overhead rate is achievable. This is a ratio-based scenario, not an identified fixed-cost saving; staff costs are not separately supported.'} This is a conditional scenario, not a forecast or promised saving.</small>
     <button type="button" onClick={()=>openSource(action.source)}>Explore the supporting figures →</button>
    </article>):<p className="np-action-empty">No positive comparison-based EBITDA improvement was identified in the checked gross-margin, order-cost or running-cost rates.</p>}
    {actions.length>1&&<p className="np-action-note">Ranked by standalone period EBITDA estimate. These opportunities use separate cost lines; do not add their amounts into one promised saving.</p>}
   </div>:<p className="np-action-empty">Choose a checked comparison to identify and quantify where to focus. No unsupported saving estimates are shown.</p>}
  </section>
  <section className="np-section np-supporting"><div className="np-section-title"><span>04</span><div><p>SUPPORTING VIEW</p><h2>Sales and profit over time</h2></div></div><NewProfitMonthlyTrend history={h} comparisonHistory={comparison} showMatchedYear={true} perOrder={perOrder}/></section>
  <section className="np-section np-deeper"><div className="np-section-title"><span>05</span><div><p>DETAIL WITHOUT THE CLUTTER</p><h2>Explore the evidence</h2></div></div>
   <details className="np-card np-explore-money"><summary>Where this period’s sales went · money-flow view<ChevronDown size={17}/></summary><p className="np-subcopy">One selected period only. This reconciled view explains where sales went; it is not a cash-flow statement.</p>{t?renderSankey(t,perOrder):<div className="np-chart-placeholder np-flow-placeholder"><strong>{currentLoading?'Loading…':'—'}</strong><p>The flow needs complete checked costs and original orders.</p></div>}{t&&yearTotals&&ratios.ebitdaMargin!==null&&yearRatios.ebitdaMargin!==null?<p className="np-sankey-comparison"><strong>This period · {currentPeriodLabel}: Profit (EBITDA){unit} {money(perOrder?t.orders>0?t.ebitda/t.orders:null:t.ebitda,perOrder)} · EBITDA margin {pct(ratios.ebitdaMargin)}.</strong><br/>Same period last year · {formatProfitPeriod(matchedYear.month!.selection.period.from,matchedYear.month!.selection.period.to)}: Profit (EBITDA){unit} {money(perOrder?yearTotals.orders>0?yearTotals.ebitda/yearTotals.orders:null:yearTotals.ebitda,perOrder)} · EBITDA margin {pct(yearRatios.ebitdaMargin)} ({((ratios.ebitdaMargin-yearRatios.ebitdaMargin)*100)>0?'+':''}{((ratios.ebitdaMargin-yearRatios.ebitdaMargin)*100).toFixed(1)} percentage points this year). The flow shows this period only; the comparison explains direction, not cause. Last-year evidence: {matchedYear.month!.evidence.versionId}.</p>:<p className="np-sankey-comparison">{matchedYear.loading?'Checking the same period last year…':'— · A same-period-last-year comparison needs complete checked figures for that actual period. The selected headline comparison is not substituted.'}</p>}</details>
   <details className="np-card" id="np-profit-breakdown"><summary>The full profit breakdown<ChevronDown size={17}/></summary><div className="np-table-wrap"><table><caption>Selected period: {currentPeriodLabel} · GBP. Rolling comparison totals are put on the selected-period basis. Per-order values use each period’s own orders; expenses are shown as positive magnitudes.</caption><thead><tr><th>Metric</th><th>Current total</th><th>Current / order</th><th>Comparison total</th><th>Comparison / order</th><th>Change total</th><th>Change / order</th></tr></thead><tbody>{rows.map(([label,key])=>{
    const currentTotal=linked[key],currentPer=currentTotal!==null&&linked.orders!==null&&linked.orders>0?currentTotal/linked.orders:null;
    const priorTotal=previousRaw&&compareScale!==null?previousRaw[key]*compareScale:null,priorPer=previousRaw&&previousRaw.orders>0?previousRaw[key]/previousRaw.orders:null;
    return <tr id={'np-row-'+key} key={key}><th scope="row">{label}</th><td>{money(currentTotal,false,currentLoading)}</td><td>{money(currentPer,true,currentLoading)}</td><td>{money(priorTotal,false,comparisonLoading)}</td><td>{money(priorPer,true,comparisonLoading)}</td><td>{signed(currentTotal===null||priorTotal===null?null:currentTotal-priorTotal,false,currentLoading||comparisonLoading)}</td><td>{signed(currentPer===null||priorPer===null?null:currentPer-priorPer,true,currentLoading||comparisonLoading)}</td></tr>;
   })}</tbody></table></div><p>Product AOV, excluding VAT and shipping and before subsequent refunds: <strong>{money(h.month&&h.month.originalOrders>0&&Number.isSafeInteger(h.month.originalProductSales)?h.month.originalProductSales/h.month.originalOrders:null,true,currentLoading)}</strong>. Original orders: <strong>{h.month?.originalOrders.toLocaleString()??(currentLoading?'Loading…':'—')}</strong>. Later refunds do not remove original orders.</p><p>{h.month?'Every figure uses its own checked source. Missing amounts stay as a dash.':missingLabel+'. No example amount replaces a missing source.'}</p></details>
   <details className="np-card"><summary>Margins and rates from the selected figures<ChevronDown size={17}/></summary><ProfitMarginComparisonBars comparisonLabel={comparisonCaption} items={([['Gross margin',ratios.grossMargin,priorRatios.grossMargin],['Contribution margin',ratios.contributionMargin,priorRatios.contributionMargin],['Profit (EBITDA) margin',ratios.ebitdaMargin,priorRatios.ebitdaMargin],['Operating profit margin',ratios.operatingMargin,priorRatios.operatingMargin]] as const).map(([label,current,previous])=>({label,current,comparison:previous}))}/><div className="np-table-wrap"><table><caption>Each period uses its own denominator. Comparison figures use the selected source period or average basis.</caption><thead><tr><th>Ratio</th><th>Selected period</th><th>{comparisonLabel}</th><th>Change (percentage points)</th></tr></thead><tbody>{([['Gross profit / net product sales','grossMargin'],['Contribution / revenue including shipping','contributionMargin'],['EBITDA / revenue including shipping','ebitdaMargin'],['Operating profit / revenue including shipping','operatingMargin'],['Net product sales / gross product sales','retainedSalesRate'],['Overheads excluding D&A / revenue including shipping','overheadRatio'],['Discounts / gross product sales','discountRate'],['Refunds / gross product sales','refundRate']] as const).map(([label,key])=><tr key={key}><th scope="row">{label}</th><td>{pct(ratios[key],currentLoading)}</td><td>{pct(priorRatios[key],comparisonLoading)}</td><td>{ratios[key]===null||priorRatios[key]===null?'—':((ratios[key]!-priorRatios[key]!)*100).toFixed(1)}</td></tr>)}</tbody></table></div><p>These are historical financial ratios, not measured customer behaviour or achievable savings. Refunds use event-period values and can relate to earlier purchases.</p></details>
   <details id="np-linked-evidence" className="np-card"><summary>Explore the Numbers · source, coverage and calculations<ChevronDown size={17}/></summary><p>Business: {h.storeId} · GBP · Europe/London. Selected period: {h.selection.period.from||'—'} – {h.selection.period.to||'—'}.</p><p>Source: authenticated, membership-limited Supabase history reporting. Fictional UK Gifts activity is synthetic, not Shopify or Xero provider acceptance.</p>{h.month?<><p>Evidence version: {h.month.evidence.versionId}. Snapshot as of {h.month.context.snapshotAsOf}. Checked at {h.month.evidence.observedAt}.</p><p>Formula: {h.month.context.formulaVersion}. Cost coverage: {h.month.evidence.costCoverage}. Monetary inputs are stored in pence; pounds round only for presentation. EBITDA = contribution after marketing − overheads excluding D&amp;A. Operating profit = EBITDA − D&amp;A. Gross margin divides gross profit by net product sales. Contribution, operating-profit and EBITDA margins divide by net product sales plus net shipping. Each per-order value uses its own original-order count.</p></>:<p>No checked figures for this selection. Missing amounts are not zero and are not replaced by examples.</p>}{compareAllowed&&comparison.month&&<p>Comparison business: {comparison.storeId}; source period: {comparison.selection.period.from} – {comparison.selection.period.to}; basis: {comparisonLabel}; evidence version: {comparison.month.evidence.versionId}; source as of {comparison.month.context.snapshotAsOf}; cost coverage: {comparison.month.evidence.costCoverage}.</p>}<h3>Data still needed</h3><ul>{NEW_PROFIT_UNLINKED.filter(item=>item!=='Automatic prior-year and broader period comparison selection').map(label=><li key={label}>{label}</li>)}</ul><p><a className="np-text-link" href="/supported-v11/history">Open the checked history →</a></p><button type="button" className="np-text-link" onClick={showSample}>View the separate fictional design example</button></details>
  </section>
  <footer className="np-footer"><span>NIGHT SCOUT</span><span>Clearer numbers. Better decisions.</span><span>Historical reporting · missing figures shown as a dash</span></footer>
 </div></AppLayout>;
}
