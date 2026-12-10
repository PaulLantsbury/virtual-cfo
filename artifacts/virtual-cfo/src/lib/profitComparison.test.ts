import test from 'node:test';
import assert from 'node:assert/strict';
import type {ProfitTotals} from './newProfitPreview';
import {profitCostOpportunities, profitComparisonStatus, profitOverheadRateEffect, profitBridgeFocusMessage} from './profitComparison.ts';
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
