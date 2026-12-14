import {xeroMerchantReadinessView,type XeroMerchantReadiness} from './xeroMerchantReadiness.ts';
/** A saved connection is never an all-clear for the business or its financial figures. */
export function setupOverview(storeId:string|null,readiness:XeroMerchantReadiness|null,pending:boolean,failed:boolean){
 if(!storeId)return {title:'Choose a business to review its setup',detail:'Connection records belong to the selected business. No other business’s records are shown.',tone:'neutral'};
 if(pending)return {title:'Checking your saved connection records…',detail:'Your reports keep their own source and coverage checks. A saved connection alone does not verify the numbers.',tone:'neutral'};
 if(failed||!readiness||readiness.storeId!==storeId)return {title:'Review your connections',detail:'The saved Xero status could not be checked. Open Connections & account mapping to see what is available and what needs attention.',tone:'warning'};
 const view=xeroMerchantReadinessView(readiness,true);
 return {title:view.title,detail:view.canUseAccountingEvidence?'A dated Xero snapshot is saved. This is not a check of every connection or a promise that the next refresh will work. Review the coverage below.':view.detail,tone:view.tone};
}
