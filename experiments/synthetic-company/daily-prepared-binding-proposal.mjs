/** Pure private amendment builder. No files, connection or observed catalogue
 * capture. Independent review inputs are required; never print its return value. */
import {createHash} from 'node:crypto';
import {validateOperatorBinding} from './daily-operator.mjs';
import {DAILY_PROTECTED_TABLES} from './daily-capability-preflight.mjs';
import {PREPARED_REFRESH_ROLE} from './daily-prepared-preflight.mjs';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function preparePrivatePreparedBinding(originalBytes,review){
 ensure(Buffer.isBuffer(originalBytes)&&originalBytes.length>0&&originalBytes.length<=1048576,'Bounded original private binding bytes required');
 ensure(review?.contract==='reviewed-prepared-feed-binding-amendment-v1'&&review.reviewAccepted===true&&sha(review.priorBindingSha256)&&digest(originalBytes)===review.priorBindingSha256,'Exact independently reviewed original binding required');
 ensure(sha(review.preparedCatalogueSha256)&&typeof review.reviewRef==='string'&&review.reviewRef.trim().length>0,'Independent prepared catalogue review required');
 let decoded;try{decoded=JSON.parse(originalBytes.toString('utf8'));}catch{throw Error('Private binding JSON could not be parsed');}const binding=validateOperatorBinding(decoded);ensure(binding.expected.preparedRefresh===undefined,'Prepared binding amendment cannot be applied twice');
 ensure(review.sourceRevision&&/^[a-f0-9]{40}$/.test(review.sourceRevision),'Exact reviewed feed source revision required');
 ensure(review.tableProtectionHashes&&Object.keys(review.tableProtectionHashes).sort().join(',')===[...DAILY_PROTECTED_TABLES].sort().join(',')&&Object.values(review.tableProtectionHashes).every(sha),'Exact reviewed source protection hash set required');
 const baseEdge=binding.expected.memberships[0];
 binding.expected.memberships=[...binding.expected.memberships,{role:PREPARED_REFRESH_ROLE,member:baseEdge.member,adminOption:false,inheritOption:false,setOption:true}];
 binding.expected.tableProtectionHashes={...review.tableProtectionHashes};
 binding.expected.preparedRefresh={role:PREPARED_REFRESH_ROLE,catalogHash:review.preparedCatalogueSha256,reviewAccepted:true,...(review.initialPublication!==undefined?{initialPublication:structuredClone(review.initialPublication)}:{})};
 // Additional management-only provenance is permitted only if independently
 // reviewed. Runtime privilege expansion is still rejected by catalogue gates.
 if(review.managementMemberships!==undefined){ensure(Array.isArray(review.managementMemberships),'Exact management membership review required');binding.expected.managementMemberships=structuredClone(review.managementMemberships);}
 validateOperatorBinding(binding);const bytes=Buffer.from(JSON.stringify(binding)+'\n','utf8');
 return {bytes,sha256:digest(bytes),review:{contract:review.contract,sourceRevision:review.sourceRevision,reviewRef:review.reviewRef,priorBindingSha256:review.priorBindingSha256}};
}

/** Narrow observed amendment to the already prepared feed. No connection,
 * financial material, membership, programme or expiry changes are permitted. */
export function preparePrivateObservedBinding(originalBytes,review){
 ensure(Buffer.isBuffer(originalBytes)&&originalBytes.length>0&&originalBytes.length<=1048576,'Bounded original private binding bytes required');
 ensure(review?.contract==='reviewed-observed-feed-binding-amendment-v1'&&review.reviewAccepted===true&&sha(review.priorBindingSha256)&&digest(originalBytes)===review.priorBindingSha256,'Exact independently reviewed original binding required');
 ensure(sha(review.preparedCatalogueSha256)&&sha(review.observedCatalogueSha256)&&sha(review.eventsProtectionSha256)&&sha(review.reviewedDaysProtectionSha256)&&/^[a-f0-9]{40}$/.test(review.sourceRevision??'')&&typeof review.reviewRef==='string'&&review.reviewRef.trim().length>0,'Exact independently reviewed observed source/catalogue pins required');
 const binding=validateOperatorBinding(JSON.parse(originalBytes.toString('utf8')));
 ensure(binding.expected.preparedRefresh?.reviewAccepted===true&&binding.expected.observedRefresh===undefined,'Existing prepared capability and fresh observed amendment required');
 ensure(binding.expected.tableProtectionHashes&&binding.expected.planProtectionHashes,'Existing financial protection bindings required');
 binding.expected.tableProtectionHashes={...binding.expected.tableProtectionHashes,events:review.eventsProtectionSha256};
 binding.expected.planProtectionHashes={...binding.expected.planProtectionHashes,reviewed_days:review.reviewedDaysProtectionSha256};
 binding.expected.preparedRefresh={...binding.expected.preparedRefresh,catalogHash:review.preparedCatalogueSha256};
 binding.expected.observedRefresh={reviewAccepted:true,catalogHash:review.observedCatalogueSha256};
 validateOperatorBinding(binding);const bytes=Buffer.from(JSON.stringify(binding)+'\n');
 return {bytes,sha256:digest(bytes),review:{contract:review.contract,sourceRevision:review.sourceRevision,reviewRef:review.reviewRef,priorBindingSha256:review.priorBindingSha256}};
}
