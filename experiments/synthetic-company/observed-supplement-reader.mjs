/** Member-scoped, read-only access to one separately reviewed finite package.
 * No financial-month seal or complete cost assertion is invented here. */
import {reviewerAuthenticator} from '../shopify/reviewer-auth.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {aggregateDailyObservedSupplement} from './daily-observed-supplement.mjs';
import {validateAdmittedObservedRow} from './observed-daily-admission.mjs';
const contract='synthetic-observed-range-v1';
const unavailable=()=>({state:'unavailable',contract,reason:'Observed records are not available for these exact dates.'});
/** Explicit public projection: private witnesses, SQL errors and arbitrary prose never cross HTTP. */
export function publicObservedRange(r,scope){
 if(r?.state==='unavailable')return unavailable();
 if(r?.state!=='supported'||r.contract!==contract||r.scope?.timezone!=='Europe/London'||Object.entries(scope).some(([k,v])=>r.scope?.[k]!==v)||!/^\d{4}-\d\d-\d\dT/.test(r.observedAt??'')||!Number.isFinite(Date.parse(r.observedAt))||!/^\d+$/.test(r.source?.sourceGeneration??'')||!/^\d{4}-\d\d-\d\d$/.test(r.source?.throughDay??'')||scope.to>r.source.throughDay)throw Error('Invalid observed presentation');
 if(['financialCosts','customerEconomics','cohortMaturity'].some(k=>r.coverage?.[k]!=='not-asserted'))throw Error('Invalid observed coverage');
 const groups={cash:'openingBankPence,closingBankPence,operatingCashPence,bankMovementPence,unsettledProviderFundsPence',customers:'originalOrders,identifiedFirstOrders,identifiedRepeatOrders,guestOrders,unknownOrders,paidFirstCustomers,identifiedCustomers,uniqueReturningCustomers',spend:'advertising,acquisition,retention,unallocated',revenue:'netProductSales,identifiedFirst,identifiedRepeat,guest,unknown',analytics:'sessions,cartSessions,checkoutSessions,purchasingSessions,orders'};
 const out={state:'supported',contract,scope:{...scope,timezone:'Europe/London'},source:{sourceGeneration:r.source.sourceGeneration,throughDay:r.source.throughDay},observedAt:r.observedAt,coverage:{financialCosts:'not-asserted',customerEconomics:'not-asserted',cohortMaturity:'not-asserted'}};
 for(const [group,keys] of Object.entries(groups)){out[group]={};for(const k of keys.split(',')){if(!Number.isSafeInteger(r[group]?.[k]))throw Error('Invalid observed amount');out[group][k]=r[group][k];}}
 if(out.cash.openingBankPence+out.cash.bankMovementPence!==out.cash.closingBankPence||out.analytics.orders!==out.customers.originalOrders)throw Error('Observed reconciliation differs');
 return {...out,limitations:['Observed synthetic activity only; not a live bank or advertising feed.','Complete costs, first-order contribution and mature payback are not established.']};
}
export function validObservedScope(s){
 if(!s||Object.keys(s).sort().join(',')!=='currency,from,storeId,to'||s.currency!=='GBP'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s.storeId))return false;
 return [s.from,s.to].every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d)&&s.from<=s.to;
}
export function createObservedSupplementService(db,auth,review,{now=()=>new Date(),dailyAdmission=false}={}){
 review=structuredClone(review);
 return {async read(scope,authorization){
  if(!validObservedScope(scope))return unavailable();
  scope=structuredClone(scope);
  const {id:userId}=await reviewerAuthenticator(auth,authorization)();
  return db.transaction(async tx=>{
   await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
   await tx.query("SELECT set_config('night_scout.profit_user_id',$1,true)",[userId]);
   const members=await tx.query('SELECT store_id FROM public.store_memberships WHERE store_id=$1 AND user_id=$2',[scope.storeId,userId]);
   if(members.rows.length!==1)throw Error('Observed store membership required');
   if(scope.storeId!==review?.pin?.storeId)return unavailable();
   const clock=now();
   try{
    const {rows}=await tx.query(`SELECT s.body,s.body_hash,s.source_generation::text source_generation,s.through_day::text through_day,c.profile,c.edition,c.date_from::text anchor,c.currency,c.timezone,g.generation::text current_generation,c.through_day::text current_through,
     ${dailyAdmission?`(SELECT body FROM finance_observed_supplement_v1.snapshots WHERE store_id=s.store_id AND source_generation=$2::bigint) accepted_body,
     finance_observed_supplement_v1.protections_intact() protections_intact,
     (SELECT COALESCE(jsonb_agg(jsonb_build_object('day',day::text,'observed_day',observed_day) ORDER BY day),'[]'::jsonb) FROM finance_daily_v1.reviewed_days WHERE day>DATE '2026-12-02' AND day<=s.through_day) admitted_days,`:''}
     (SELECT count(*)::text FROM finance_history_v2.events e WHERE e.store_id=s.store_id AND e.event_date>=c.date_from AND e.event_date<=s.through_day) prefix_event_count,
     EXISTS(SELECT 1 FROM finance_history_v2.correction_versions v WHERE v.store_id=s.store_id) has_corrections,
     EXISTS(SELECT 1 FROM finance_history_v2.invalidations i JOIN finance_history_v2.seals fs USING(snapshot_id) WHERE fs.store_id=s.store_id) has_invalidations,
     EXISTS(SELECT 1 FROM finance_review_supplement_v1.snapshots o WHERE o.store_id=s.store_id AND o.snapshot_id=$3::uuid AND o.kind='cash' AND o.date_from=DATE '2026-10-01' AND o.date_to=DATE '2026-10-31' AND NOT o.invalidated AND o.body_hash=$4 AND (o.body->'payload'->'evidence'->'accounts'->0->>'closing')::bigint=(s.body->'source'->>'openingBankPence')::bigint) opening_matches
     FROM finance_observed_supplement_v1.snapshots s JOIN finance_history_v2.contracts c USING(store_id) JOIN finance_history_v2.source_generations g USING(store_id)
     WHERE s.store_id=$1 AND ${dailyAdmission?'s.source_generation=(SELECT max(source_generation) FROM finance_observed_supplement_v1.snapshots WHERE store_id=$1 AND source_generation>=$2::bigint)':'s.source_generation=$2::bigint'} LIMIT 2`,[scope.storeId,review.pin.sourceGeneration,review.openingCashSnapshot?.snapshotId,review.openingCashSnapshot?.bodyHash]);
    if(rows.length!==1)return unavailable();
    const r=rows[0],admitted=dailyAdmission?validateAdmittedObservedRow(r,review,{now:clock}):{pin:review.pin,prefixEventCount:review.prefixEventCount};
    if(!admitted)return unavailable();
    const p=admitted.pin;
    if((!dailyAdmission&&r.body_hash!==review.bodyHash)||digest(r.body)!==r.body_hash||r.source_generation!==p.sourceGeneration||!/^[1-9]\d*$/.test(r.current_generation)||BigInt(r.current_generation)<BigInt(p.sourceGeneration)||r.through_day!==p.throughDay||r.current_through<p.throughDay||r.current_through>'2026-12-19'||r.edition!==p.edition||r.profile!==r.body.source.profile||r.anchor!==r.body.source.anchor||r.currency!=='GBP'||r.timezone!=='Europe/London'||r.prefix_event_count!==String(admitted.prefixEventCount)||r.has_corrections!==false||r.has_invalidations!==false||r.opening_matches!==true)return unavailable();
    return {state:'supported',...aggregateDailyObservedSupplement(r.body,p,{from:scope.from,to:scope.to},{now:clock})};
   }catch{return unavailable();}
  });
 }};
}
