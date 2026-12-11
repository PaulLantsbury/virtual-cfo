import { profitComparisonStatus, profitOverheadRateEffect, profitBridgeFocusMessage } from '@/lib/profitComparison';
import type { ProfitTotals, ProfitKey } from '@/lib/newProfitPreview';
import './profit-change-bridge.css';

type Props = {
  current: ProfitTotals | null;
  comparison: ProfitTotals | null;
  perOrder: boolean;
  comparisonScale: number;
  currentLabel: string;
  comparisonLabel: string;
  onOpenSource: (key: ProfitKey) => void;
};

type Status = 'good' | 'bad' | 'neutral';
const currency = (pence: number, perOrder: boolean) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'GBP', minimumFractionDigits: perOrder ? 2 : 0, maximumFractionDigits: perOrder ? 2 : 0,
}).format(pence / 100);
const changeText = (pence: number, perOrder: boolean) => `${pence > 0 ? '+' : pence < 0 ? '−' : ''}${currency(Math.abs(pence), perOrder)}`;
const statusOf = profitComparisonStatus;

export function ProfitChangeBridge({ current, comparison, perOrder, comparisonScale, currentLabel, comparisonLabel, onOpenSource }: Props) {
  if (!current || !comparison || current.orders <= 0 || comparison.orders <= 0 || !Number.isFinite(comparisonScale) || comparisonScale <= 0) {
    return <div className="np-bridge-unavailable" role="status"><strong>A checked comparison is not ready.</strong><p>The bridge needs complete sales, original orders and cost figures for both periods. No sample values are used here.</p></div>;
  }

  const selected = (values: ProfitTotals, key: ProfitKey, scale: number) => perOrder ? values[key] / values.orders : values[key] * scale;
  const pScale = comparisonScale;
  const priorProfit = selected(comparison, 'ebitda', pScale);
  const currentProfit = selected(current, 'ebitda', 1);
  const revenueMove = selected(current, 'sales', 1) + selected(current, 'shipping', 1) - selected(comparison, 'sales', pScale) - selected(comparison, 'shipping', pScale);
  const cogsMove = selected(comparison, 'cogs', pScale) - selected(current, 'cogs', 1);
  const variableMove = selected(comparison, 'variable', pScale) - selected(current, 'variable', 1);
  const adMove = selected(comparison, 'advertising', pScale) - selected(current, 'advertising', 1);
  const overheadMove = selected(comparison, 'cashOverheads', pScale) - selected(current, 'cashOverheads', 1);
  const totalMove = currentProfit - priorProfit;
  const reconciles = Math.abs(priorProfit + revenueMove + cogsMove + variableMove + adMove + overheadMove - currentProfit) < 2;

  const priorCogsRate = comparison.sales > 0 ? comparison.cogs / comparison.sales : null;
  const expectedCogs = priorCogsRate === null ? null : perOrder ? current.sales / current.orders * priorCogsRate : current.sales * priorCogsRate;
  const currentCogs = perOrder ? current.cogs / current.orders : current.cogs;
  const cogsGap = expectedCogs === null ? null : expectedCogs - currentCogs;

  const priorVariableRate = comparison.orders > 0 ? comparison.variable / comparison.orders : null;
  const expectedVariable = priorVariableRate === null ? null : perOrder ? priorVariableRate : priorVariableRate * current.orders;
  const currentVariable = perOrder ? current.variable / current.orders : current.variable;
  const variableGap = expectedVariable === null ? null : expectedVariable - currentVariable;

  const currentRevenue = current.sales + current.shipping;
  const currentOverheadRate = currentRevenue > 0 ? current.cashOverheads / currentRevenue : null;
  const salesPerOrderMove = current.sales / current.orders - comparison.sales / comparison.orders;
  const variablePerOrderMove = current.variable / current.orders - comparison.variable / comparison.orders;
  const focusMessage = profitBridgeFocusMessage(salesPerOrderMove, variablePerOrderMove);
  const overheadRateGap = profitOverheadRateEffect(current, comparison, perOrder);
  const steps: { title: string; action: string; movement: number; detail: string; status: Status; source: ProfitKey; movementLabel?: string; detailStatus?: Status }[] = [
    { title: 'Revenue (incl. shipping)', action: revenueMove >= 0 ? 'Sales rose' : 'Sales fell', movement: revenueMove, detail: 'Net product sales + shipping', status: statusOf(revenueMove), source: 'sales' },
    { title: 'Product costs', action: 'Product costs changed', movement: cogsMove, detail: cogsGap === null || priorCogsRate === null ? 'Rate not assessed' : `Expected at ${(priorCogsRate * 100).toFixed(1)}% of sales · ${changeText(cogsGap, perOrder)} vs expected`, status: cogsGap === null ? 'neutral' : statusOf(cogsGap), source: 'cogs', detailStatus: cogsGap === null ? 'neutral' : statusOf(cogsGap) },
    { title: 'Variable costs', action: 'Costs to serve orders changed', movement: variableMove, detail: variableGap === null ? 'Cost per order not assessed' : `Rate effect vs ${currency(priorVariableRate!, true)}/order · ${changeText(variableGap, perOrder)}`, status: variableGap === null ? 'neutral' : statusOf(variableGap), source: 'variable', detailStatus: variableGap === null ? 'neutral' : statusOf(variableGap) },
    { title: 'Advertising', action: adMove >= 0 ? 'Spent less' : 'Spent more', movement: adMove, detail: 'Effect on recorded profit; marketing return not assessed', status: statusOf(adMove), source: 'advertising' },
    { title: 'Overheads (excluding D&A)', action: 'Running costs changed', movement: overheadMove, detail: overheadRateGap === null ? 'Rate not assessed' : `${(currentOverheadRate! * 100).toFixed(1)}% of revenue · ${changeText(overheadRateGap, perOrder)} vs prior rate`, status: overheadRateGap === null ? 'neutral' : statusOf(overheadRateGap), source: 'cashOverheads', detailStatus: overheadRateGap === null ? 'neutral' : statusOf(overheadRateGap) },
  ];

  return <section className="np-bridge-panel" aria-labelledby="np-bridge-title">
    <header className="np-bridge-heading"><div><span className="np-eyebrow">SHOW ME WHY</span><h2 id="np-bridge-title">What changed from {comparisonLabel} to {currentLabel}?</h2><p>Follow each movement. The smaller note checks whether costs changed in line with sales or orders.</p></div><div className="np-bridge-legend" aria-label="Bridge status key"><span><i className="good"/> Better</span><span><i className="neutral"/> In line</span><span><i className="bad"/> Worse</span></div></header>
    {!reconciles && <p role="status" className="np-bridge-warning">The selected source figures do not reconcile completely, so this bridge is withheld.</p>}
    {reconciles && <div className="np-bridge-flow" aria-label="Profit change bridge">
      <BridgeCard endpoint tag={/last year/i.test(comparisonLabel)?'EBITDA (last year)':'EBITDA (comparison period)'} title="Profit (EBITDA)" amount={currency(priorProfit, perOrder)} detail={`${currency(comparison.ebitda / comparison.orders, true)} per order · ${comparisonLabel}`} status="neutral" onClick={() => onOpenSource('ebitda')} />
      {steps.map(step => <BridgeCard key={step.source} tag={step.title.toUpperCase()} title={step.action} amount={changeText(step.movement, perOrder)} detail={step.detail} status={Math.abs(step.movement) < 1 ? 'neutral' : step.source === 'cogs' || step.source === 'variable' || step.source === 'cashOverheads' ? 'neutral' : statusOf(step.movement)} detailStatus={step.detailStatus} onClick={() => onOpenSource(step.source)} />)}
      <BridgeCard endpoint tag="EBITDA (current period)" title="Profit (EBITDA)" amount={currency(currentProfit, perOrder)} detail={`${currency(current.ebitda / current.orders, true)} per order · change ${changeText(totalMove, perOrder)}`} status={statusOf(totalMove)} onClick={() => onOpenSource('ebitda')} />
    </div>}
    {reconciles && <p className="np-bridge-focus">{focusMessage}</p>}
    <p className="np-bridge-source-note">Select a box to open its checked figures in the full profit breakdown. Green, black and red describe the comparison shown in this diagram; they do not prove a cause or guarantee a saving.</p>
  </section>;
}

function BridgeCard({ tag, title, amount, detail, status, detailStatus, onClick, endpoint = false }: { tag: string; title: string; amount: string; detail: string; status: Status; detailStatus?: Status; onClick: () => void; endpoint?: boolean }) {
  return <article className={`np-bridge-card ${endpoint ? 'np-bridge-endpoint' : ''}`}>
    <button type="button" className="np-bridge-source" onClick={onClick} aria-label={`Open source figures for ${tag.toLowerCase()}`}>
      <span className="np-bridge-tag">{tag}</span><strong className="np-bridge-card-title">{title}</strong>
      <b className={`np-bridge-amount ${status}`}>{amount}</b>
      <span className={`np-bridge-detail ${detailStatus ?? 'neutral'}`}>{detail}</span>
      <span className="np-bridge-source-link">View source figures ↓</span>
    </button>
  </article>;
}
