import type { ProfitKey, ProfitTotals } from '../lib/newProfitPreview';

export type ProfitEngineAction = {
  key: 'gross-margin' | 'order-cost' | 'running-cost';
  source: ProfitKey;
  impactPence: number;
  impactPerOrderPence: number;
  currentRate: number;
  comparisonRate: number;
  targetRate: number;
  rateUnit: 'margin' | 'per-order' | 'revenue';
};

/** Standalone, conditional period EBITDA opportunities. Benefits use disjoint P&L lines. */
export function buildProfitEngineActions(current: ProfitTotals | null, comparison: ProfitTotals | null): ProfitEngineAction[] {
  if (!current || !comparison || current.orders <= 0 || comparison.orders <= 0) return [];
  const actions: ProfitEngineAction[] = [];
  if (current.sales > 0 && comparison.sales > 0) {
    const currentRate = current.grossProfit / current.sales;
    const comparisonRate = comparison.grossProfit / comparison.sales;
    const targetRate = currentRate + Math.min(0.01, comparisonRate - currentRate);
    const targetLift = targetRate - currentRate;
    if (targetLift > 0) actions.push({
      key: 'gross-margin', source: 'grossProfit', impactPence: targetLift * current.sales,
      impactPerOrderPence: targetLift * current.sales / current.orders,
      currentRate, comparisonRate, targetRate, rateUnit: 'margin',
    });
  }
  const currentOrderCost = current.variable / current.orders;
  const comparisonOrderCost = comparison.variable / comparison.orders;
  if (currentOrderCost > comparisonOrderCost) actions.push({
    key: 'order-cost', source: 'variable', impactPence: (currentOrderCost - comparisonOrderCost) * current.orders,
    impactPerOrderPence: currentOrderCost - comparisonOrderCost,
    currentRate: currentOrderCost, comparisonRate: comparisonOrderCost,
    targetRate: comparisonOrderCost, rateUnit: 'per-order',
  });
  const currentRevenue = current.sales + current.shipping;
  const comparisonRevenue = comparison.sales + comparison.shipping;
  if (currentRevenue > 0 && comparisonRevenue > 0) {
    const currentRate = current.cashOverheads / currentRevenue;
    const comparisonRate = comparison.cashOverheads / comparisonRevenue;
    const impactPence = (currentRate - comparisonRate) * currentRevenue;
    if (impactPence > 0) actions.push({
      key: 'running-cost', source: 'cashOverheads', impactPence,
      impactPerOrderPence: impactPence / current.orders,
      currentRate, comparisonRate, targetRate: comparisonRate, rateUnit: 'revenue',
    });
  }
  const priority: Record<ProfitEngineAction['key'], number> = { 'gross-margin': 0, 'order-cost': 1, 'running-cost': 2 };
  return actions.filter(action => Number.isFinite(action.impactPence) && action.impactPence > 0)
    .sort((a, b) => b.impactPence - a.impactPence || priority[a.key] - priority[b.key])
    .slice(0, 3);
}
