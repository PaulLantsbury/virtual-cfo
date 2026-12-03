/** Finite admitted extension validation. No generator, clock substitution or latest-row fallback. */
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {validateDailyObservedSupplement} from './daily-observed-supplement.mjs';
export function validateAdmittedObservedRow(row,review,{now=new Date()}={}){
 try{
  const base=row.accepted_body,body=row.body;
  if(row.protections_intact!==true||digest(base)!==review.bodyHash||!validateDailyObservedSupplement(base,review.pin,{now}))return null;
  const pin={...review.pin,sourceGeneration:row.source_generation,throughDay:row.through_day};
  if(BigInt(pin.sourceGeneration)<BigInt(review.pin.sourceGeneration)||pin.throughDay<review.pin.throughDay||!validateDailyObservedSupplement(body,pin,{now})||digest(body)!==row.body_hash)return null;
  const n=base.days.length;
  if(digest(body.days.slice(0,n))!==digest(base.days)||body.source.openingBankPence!==base.source.openingBankPence||Date.parse(body.observedAt)<Date.parse(base.observedAt))return null;
  if(pin.throughDay===review.pin.throughDay){if(row.body_hash!==review.bodyHash||pin.sourceGeneration!==review.pin.sourceGeneration)return null;}
  else if(BigInt(pin.sourceGeneration)<=BigInt(review.pin.sourceGeneration))return null;
  const days=row.admitted_days;
  if(!Array.isArray(days)||days.length!==body.days.length-n||days.length>17)return null;
  for(let i=0;i<days.length;i++)if(days[i].day!==body.days[n+i].date||digest(days[i].observed_day?.row)!==digest(body.days[n+i]))return null;
  return {pin,prefixEventCount:review.prefixEventCount+body.days.slice(n).reduce((sum,d)=>sum+d.sourceEventCount,0)};
 }catch{return null;}
}
