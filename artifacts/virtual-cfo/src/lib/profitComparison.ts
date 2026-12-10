import type { ReportingSelection } from './reportingSelection';
import type { ProfitTotals } from './newProfitPreview';

/** Positive gaps are conditional savings from returning to the earlier rate.
 * Rates use their own drivers, not scaled raw cost totals. Missing or non-positive
 * denominators withhold the corresponding opportunity. All amounts are pence. */
export function profitCostOpportunities(current: ProfitTotals | null, previous: ProfitTotals | null) {
  if (!current || !previous) return { productCostGap: null, variableGap: null };
  const productCostGap = current.sales > 0 && previous.sales > 0
    ? current.cogs - (previous.cogs / previous.sales) * current.sales : null;
  const variableGap = current.orders > 0 && previous.orders > 0
    ? current.variable - (previous.variable / previous.orders) * current.orders : null;
  return { productCostGap, variableGap };
}

/** This threshold is in pence; convert rate movements to their money effect first. */
export function profitComparisonStatus(pence: number): 'good' | 'bad' | 'neutral' {
  return Math.abs(pence) < 1 ? 'neutral' : pence > 0 ? 'good' : 'bad';
}

export function profitOverheadRateEffect(current: ProfitTotals, previous: ProfitTotals, perOrder: boolean): number | null {
  const currentRevenue = current.sales + current.shipping;
  const previousRevenue = previous.sales + previous.shipping;
  if (currentRevenue <= 0 || previousRevenue <= 0 || (perOrder && current.orders <= 0)) return null;
  const effect = (previous.cashOverheads / previousRevenue - current.cashOverheads / currentRevenue) * currentRevenue;
  return perOrder ? effect / current.orders : effect;
}

export function profitBridgeFocusMessage(salesPerOrderMove: number, variablePerOrderMove: number): string {
  const unitMoney = (pence: number) => new Intl.NumberFormat('en-GB', {style:'currency', currency:'GBP', minimumFractionDigits:2, maximumFractionDigits:2}).format(Math.abs(pence) / 100);
  if (salesPerOrderMove < -1) return `Find out why each order brought in ${unitMoney(salesPerOrderMove)} less in product sales. ${variablePerOrderMove > 1 ? 'Then check the extra cost per order.' : variablePerOrderMove < -1 ? 'Order costs were lower per order.' : 'Order costs per order were broadly steady.'}`;
  if (salesPerOrderMove > 1 && variablePerOrderMove > 1) return `Product sales per order improved by ${unitMoney(salesPerOrderMove)}. Check whether the extra ${unitMoney(variablePerOrderMove)} to serve each order is using up that gain.`;
  if (salesPerOrderMove > 1) return `Product sales per order improved by ${unitMoney(salesPerOrderMove)}. Check whether that improvement is reaching profit.`;
  if (variablePerOrderMove > 1) return `Product sales per order were broadly steady. The extra ${unitMoney(variablePerOrderMove)} to serve each order is the clearest pressure to investigate.`;
  return 'Product sales and order costs were broadly steady per order. Check the cost-rate boxes for the clearest change.';
}

/** Rolling references contain three complete months or twelve actual weeks.
 * Partial calendar months have no approved monthly normalization, so withhold
 * their rolling comparison instead of inventing an average month length. */
export function profitReportingComparisonScale(
  selection: Pick<ReportingSelection, 'comparison' | 'view'>,
  currentRange: {from:string;to:string} | null,
  comparisonRange: {from:string;to:string} | null,
): number | null {
  if (selection.comparison !== 'rolling') return 1;
  if (!currentRange || !comparisonRange) return null;
  const from = new Date(currentRange.from + 'T00:00:00Z');
  const to = new Date(currentRange.to + 'T00:00:00Z');
  const days = (to.getTime() - from.getTime()) / 86_400_000 + 1;
  if (!Number.isFinite(days) || days <= 0) return null;
  if (selection.view === 'weekly') return days / 84;
  const next = new Date(to); next.setUTCDate(next.getUTCDate() + 1);
  if (from.getUTCDate() !== 1 || next.getUTCDate() !== 1) return null;
  const months = (next.getUTCFullYear() - from.getUTCFullYear()) * 12 + next.getUTCMonth() - from.getUTCMonth();
  return months > 0 ? months / 3 : null;
}
