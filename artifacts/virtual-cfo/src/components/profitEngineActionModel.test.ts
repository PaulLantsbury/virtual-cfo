import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProfitEngineActions } from './profitEngineActionModel.ts';
import type { ProfitTotals } from '../lib/newProfitPreview.ts';

const totals = (values: Partial<ProfitTotals> = {}): ProfitTotals => ({
  gross: 100_000, discounts: 0, reversals: 0, sales: 100_000, shipping: 0,
  cogs: 40_000, variable: 10_000, advertising: 0, overheads: 10_000, da: 0,
  orders: 100, grossProfit: 60_000, contribution: 50_000, cashOverheads: 10_000,
  ebitda: 40_000, operatingProfit: 40_000, ...values,
});

test('period opportunities are ranked and gross-margin recovery is capped at one point', () => {
  const current = totals({sales:100_000, cogs:42_000, grossProfit:58_000, variable:20_000, cashOverheads:20_000, orders:100});
  const comparison = totals({sales:80_000, cogs:32_000, grossProfit:48_000, variable:15_000, cashOverheads:10_000, orders:100});
  const actions = buildProfitEngineActions(current, comparison);
  assert.deepEqual(actions.map(action => action.key), ['running-cost', 'order-cost', 'gross-margin']);
  const margin = actions.find(action => action.key === 'gross-margin')!;
  assert.equal(margin.targetRate, 0.59);
  assert.ok(Math.abs(margin.impactPence-1_000)<1e-8);
  assert.ok(Math.abs(margin.impactPerOrderPence-10)<1e-8);
  assert.equal(actions.length, 3);
});

test('gross-margin recovery never exceeds the comparison benchmark and overlapping product-cost claims are omitted', () => {
  const current = totals({sales:100_000, cogs:39_600, grossProfit:60_400});
  const comparison = totals({sales:100_000, cogs:39_000, grossProfit:61_000});
  const actions = buildProfitEngineActions(current, comparison);
  const margin = actions.find(action => action.key === 'gross-margin')!;
  assert.equal(margin.targetRate, 0.61);
  assert.ok(Math.abs(margin.impactPence-600)<1e-8);
  assert.equal(actions.some(action => action.key === 'product-cost'), false);
});

test('no unsupported opportunity is created when rates are already at or better than comparison', () => {
  const baseline = totals();
  const better = totals({sales:110_000, cogs:40_000, grossProfit:70_000, variable:8_000, cashOverheads:8_000});
  assert.deepEqual(buildProfitEngineActions(better, baseline), []);
  assert.deepEqual(buildProfitEngineActions(null, baseline), []);
  assert.deepEqual(buildProfitEngineActions(baseline, totals({orders:0})), []);
});
