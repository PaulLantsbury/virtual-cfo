/** Bounded offline material for the existing finite programme. No database,
 * grants, scheduler, publication or automatic reader promotion is performed. */
import {prepareDailyObservedSupplement,validateDailyObservedSupplement,DAILY_OBSERVED_CEILING} from './daily-observed-supplement.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {addDays} from './generator.mjs';
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(',')===keys.split(',').sort().join(',');
const positive=v=>typeof v==='string'&&/^[1-9]\d{0,15}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
/** Checkpoint is reviewed read-only evidence, NOT an authenticated receipt.
 * A real publication must recheck its generation/horizon and every event proof
 * transactionally, using a separately approved exact operation. */
export function prepareObservedRefreshMaterial(previous,review,checkpoint,{observedAt,now=new Date()}={}){
 ensure(now instanceof Date&&Number.isFinite(+now),'Valid review clock required');
 ensure(review&&sha(review.bodyHash)&&digest(previous)===review.bodyHash&&validateDailyObservedSupplement(previous,review.pin,{now}),'Accepted prior observed body required');
 ensure(exact(checkpoint,'storeId,edition,sourceGeneration,throughDay,preparedGeneration,programmeCeiling,corrections,invalidations')&&checkpoint.storeId===review.pin.storeId&&checkpoint.edition===review.pin.edition&&positive(checkpoint.sourceGeneration)&&checkpoint.preparedGeneration===checkpoint.sourceGeneration&&BigInt(checkpoint.sourceGeneration)>=BigInt(review.pin.sourceGeneration),'Matched current financial and prepared generation required');
 ensure(checkpoint.programmeCeiling===DAILY_OBSERVED_CEILING&&checkpoint.throughDay>=review.pin.throughDay&&checkpoint.throughDay<=DAILY_OBSERVED_CEILING,'Existing finite programme horizon required');
 ensure(checkpoint.corrections===0&&checkpoint.invalidations===0,'Changed source authority requires separate review');
 if(checkpoint.throughDay===review.pin.throughDay)return Object.freeze({state:'unchanged',remoteApplied:false,bodyHash:review.bodyHash,throughDay:review.pin.throughDay,newDays:0});
 ensure(BigInt(checkpoint.sourceGeneration)>BigInt(review.pin.sourceGeneration),'New observed days require a later source generation');
 const pin={storeId:checkpoint.storeId,edition:checkpoint.edition,sourceGeneration:checkpoint.sourceGeneration,throughDay:checkpoint.throughDay};
 const plan=prepareDailyObservedSupplement({pin,observedAt},{now});
 ensure(plan.body.source.openingBankPence===previous.source.openingBankPence,'Accepted opening cash differs');
 ensure(digest(plan.body.days.slice(0,previous.days.length))===digest(previous.days),'Accepted observed prefix changed');
 const added=plan.body.days.slice(previous.days.length);
 ensure(added.length>0&&added[0].date===addDays(previous.scope.to,1)&&added.at(-1).date===pin.throughDay,'Contiguous completed new days required');
 return Object.freeze({state:'prepared-only',remoteApplied:false,publicationAllowed:false,readerPromotionAllowed:false,plan,pin,newDays:added.length,newFrom:added[0].date,newTo:added.at(-1).date,previousBodyHash:review.bodyHash,acceptedPrefixHash:digest(previous.days),requiredBeforePublication:['fresh exact generation and horizon','whole anchored source count and all daily event ID/hash proofs','unchanged opening cash and correction/invalidation protections','exact reviewed material and explicit bounded publication approval','independent committed readback before reader promotion']});
}
