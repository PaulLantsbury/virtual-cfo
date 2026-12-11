import test from 'node:test';
import assert from 'node:assert/strict';
import {formatProfitPeriod} from './profitEngineDisplay.ts';
import {reviewedSeriesSelections} from '../lib/reviewedHistorySeries.ts';
test('spoken complete-month, multi-month and exact partial dates',()=>{
 assert.equal(formatProfitPeriod('2026-11-01','2026-11-30'),'November 2026');
 assert.equal(formatProfitPeriod('2026-08-01','2026-10-31'),'August to October 2026');
 assert.equal(formatProfitPeriod('2025-12-01','2026-02-28'),'December 2025 to February 2026');
 assert.equal(formatProfitPeriod('2026-11-02','2026-11-08'),'2 to 8 November 2026');
 assert.equal(formatProfitPeriod('2026-10-15','2026-11-14'),'15 October to 14 November 2026');
});
test('chart prior-year series resolves its own checked versions independently of rolling headline',()=>{
 const months=Array.from({length:25},(_,i)=>{const d=new Date(Date.UTC(2024,10+i,1));return {from:d.toISOString().slice(0,10),to:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).toISOString().slice(0,10),versionId:`version-${i}`,snapshotId:`version-${i}`};});
 const selected={storeId:'company',currency:'GBP',timezone:'Europe/London',edition:'edition',anchor:'2024-11-01',versionId:months[24].versionId,period:months[24]};
 const prior=reviewedSeriesSelections(months as any,selected as any,12,-12);
 assert.equal(prior.length,12);assert.equal(prior.at(-1)?.period.from,'2025-11-01');assert.equal(prior.at(-1)?.versionId,'version-12');
 assert.equal(prior[0].period.from,'2024-12-01');assert.ok(prior.every(p=>p.storeId==='company'));
 assert.deepEqual(reviewedSeriesSelections(months.filter(m=>m.from!=='2025-06-01') as any,selected as any,12,-12),[]);
});
