import test from 'node:test';
import assert from 'node:assert/strict';
import type {ProfitTotals} from './newProfitPreview';
import {profitCostOpportunities, profitComparisonStatus, profitOverheadRateEffect, profitBridgeFocusMessage, profitReportingComparisonScale} from './profitComparison.ts';
const totals = (sales:number,cogs:number,variable:number,cashOverheads:number,orders=100):ProfitTotals => ({gross:sales,discounts:0,reversals:0,sales,shipping:0,cogs,variable,advertising:0,overheads:cashOverheads,da:0,orders,grossProfit:sales-cogs,contribution:sales-cogs-variable,cashOverheads,ebitda:sales-cogs-variable-cashOverheads,operatingProfit:sales-cogs-variable-cashOverheads});
const previous=totals(100000,40000,10000,10000);
test('worse cost rates identify only the excess versus prior sales/order rates',()=>{
 assert.deepEqual(profitCostOpportunities(totals(100000,50000,20000,20000),previous),{productCostGap:10000,variableGap:10000});
 const growth=totals(150000,65000,18000,10000,150);
 assert.deepEqual(profitCostOpportunities(growth,previous),{productCostGap:5000,variableGap:3000});
});
test('improved or unchanged rates do not become positive savings opportunities',()=>{
 assert.deepEqual(profitCostOpportunities(totals(90000,27000,5000,4500),previous),{productCostGap:-9000,variableGap:-5000});
 assert.deepEqual(profitCostOpportunities(totals(150000,60000,15000,10000,150),previous),{productCostGap:0,variableGap:0});
});
test('missing and zero/negative drivers withhold dependent cost opportunities',()=>{
 assert.deepEqual(profitCostOpportunities(null,previous),{productCostGap:null,variableGap:null});
 assert.deepEqual(profitCostOpportunities(previous,null),{productCostGap:null,variableGap:null});
 assert.deepEqual(profitCostOpportunities(totals(0,5000,100,0,0),previous),{productCostGap:null,variableGap:null});
 assert.equal(profitCostOpportunities(totals(-1,5000,100,0),previous).productCostGap,null);
 assert.equal(profitCostOpportunities(previous,totals(0,0,100,0)).productCostGap,null);
 assert.equal(profitCostOpportunities(previous,totals(100000,40000,10000,10000,0)).variableGap,null);
});
test('running-cost status uses the money effect of fractional rates in total and per-order modes',()=>{
 const lower=totals(90000,27000,5000,4500),higher=totals(100000,50000,20000,20000);
 assert.equal(profitOverheadRateEffect(lower,previous,false),4500);
 assert.equal(profitOverheadRateEffect(lower,previous,true),45);
 assert.equal(profitComparisonStatus(profitOverheadRateEffect(lower,previous,false)!), 'good');
 assert.equal(profitComparisonStatus(profitOverheadRateEffect(higher,previous,true)!), 'bad');
 assert.equal(profitComparisonStatus(profitOverheadRateEffect(previous,previous,false)!), 'neutral');
 assert.equal(profitOverheadRateEffect(totals(0,0,0,0),previous,false),null);
 assert.equal(profitOverheadRateEffect(totals(100000,0,0,0,0),previous,true),null);
});
test('lower sales do not imply an extra order cost when its rate improved or stayed level',()=>{
 assert.equal(profitBridgeFocusMessage(-100,-50),'Find out why each order brought in £1.00 less in product sales. Order costs were lower per order.');
 assert.match(profitBridgeFocusMessage(-100,0),/broadly steady/);
 assert.doesNotMatch(profitBridgeFocusMessage(-100,-50),/extra cost/);
 assert.match(profitBridgeFocusMessage(-100,50),/extra cost per order/);
});

const rollingMonths={comparison:'rolling',view:'monthly'} as const;
const rollingWeeks={comparison:'rolling',view:'weekly'} as const;
const reference={from:'2026-06-01',to:'2026-08-31'};
test('monthly rolling scales only complete calendar months, including differing month lengths',()=>{
 assert.equal(profitReportingComparisonScale(rollingMonths,{from:'2026-09-01',to:'2026-09-30'},reference),1/3);
 assert.equal(profitReportingComparisonScale(rollingMonths,{from:'2026-09-01',to:'2026-11-30'},reference),1);
 assert.equal(profitReportingComparisonScale(rollingMonths,{from:'2024-02-01',to:'2024-02-29'},reference),1/3);
 assert.equal(profitReportingComparisonScale(rollingMonths,{from:'2026-02-01',to:'2026-02-28'},reference),1/3);
});
test('monthly rolling withholds partial single and crossing-month calendar ranges',()=>{
 for(const range of [{from:'2026-11-02',to:'2026-11-30'},{from:'2026-11-01',to:'2026-11-29'},{from:'2026-10-15',to:'2026-11-14'}]) assert.equal(profitReportingComparisonScale(rollingMonths,range,reference),null);
 assert.equal(profitReportingComparisonScale(rollingMonths,null,reference),null);
 assert.equal(profitReportingComparisonScale(rollingMonths,{from:'2026-11-01',to:'2026-11-30'},null),null);
});
test('weekly rolling uses actual inclusive days over84 even for custom partial weeks',()=>{
 assert.equal(profitReportingComparisonScale(rollingWeeks,{from:'2026-11-02',to:'2026-11-08'},reference),7/84);
 assert.equal(profitReportingComparisonScale(rollingWeeks,{from:'2026-11-02',to:'2026-11-11'},reference),10/84);
});
test('prior-year and explicit earlier comparisons retain their exact unscaled period amounts',()=>{
 for(const comparison of ['last-year','custom','none'] as const) for(const view of ['monthly','weekly'] as const) assert.equal(profitReportingComparisonScale({comparison,view},{from:'2026-10-15',to:'2026-11-14'},reference),1);
});
