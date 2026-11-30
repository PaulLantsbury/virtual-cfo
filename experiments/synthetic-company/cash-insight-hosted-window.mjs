/** TEMPORARY staging review window. Cleanup restores the pre-review website. */
export const CASH_REVIEW_HOST='night-scout-xero-staging.onrender.com';
export const CASH_REVIEW_START=Date.parse('2026-11-30T15:55:00Z');
export const CASH_REVIEW_END=Date.parse('2026-11-30T16:40:00Z');
export function cashReviewTimeActive(now=Date.now()){return Number.isFinite(now)&&now>=CASH_REVIEW_START&&now<CASH_REVIEW_END;}
export function hostedCashReviewEnabled(hostname,now=Date.now()){return hostname===CASH_REVIEW_HOST&&cashReviewTimeActive(now);}
