import type {ObservedRange} from '../observedSupplementEvidence';
import type {ScoutSnapshot} from './overview-model';
/** Observation identity is explicitly separate from a sealed financial version. */
export function observedScoutSnapshot(r:ObservedRange|null):ScoutSnapshot|null{
 if(!r)return null;
 return {scope:{...r.scope,versionId:'observed-source-generation:'+r.source.sourceGeneration},financial:{sales:r.revenue.netProductSales,contribution:null,ebitda:null,overheads:null,advertising:r.spend.advertising,orders:r.customers.originalOrders},cash:{operatingCash:r.cash.operatingCashPence,openingBank:r.cash.openingBankPence,closingBank:r.cash.closingBankPence,bankMovement:r.cash.bankMovementPence,stock:null,debtors:null,settlements:null,supplierCredit:null,otherWorkingCapital:null},acquisition:{cac:r.customers.paidFirstCustomers>0?r.spend.acquisition/r.customers.paidFirstCustomers:null,firstOrderContribution:null,sessions:r.analytics.sessions,purchasingSessions:r.analytics.purchasingSessions,newCustomers:r.customers.identifiedFirstOrders,repeatOrders:r.customers.identifiedRepeatOrders,repeatRevenue:r.revenue.identifiedRepeat}};
}
/** Keep the sealed financial identity; observations fill only missing matching supplements. */
export function withObservedScoutSnapshot(current:ScoutSnapshot|null,r:ObservedRange|null):ScoutSnapshot|null{
 const observed=observedScoutSnapshot(r);if(!current)return observed;if(!observed)return current;
 if(['storeId','currency','timezone','from','to'].some(k=>(current.scope as any)[k]!== (observed.scope as any)[k])||current.financial.sales!==observed.financial.sales||current.financial.orders!==observed.financial.orders)return current;
 return {...current,cash:current.cash??observed.cash,acquisition:current.acquisition??observed.acquisition};
}

/** Describe only observation supplements actually used by the merged snapshot. */
export function observedScoutSources(base:ScoutSnapshot|null,merged:ScoutSnapshot|null,r:ObservedRange|null){
 if(!r||!merged)return null;
 const cash=!!merged.cash&&merged.cash!==base?.cash,customers=!!merged.acquisition&&merged.acquisition!==base?.acquisition;
 if(!cash&&!customers)return null;
 return {cash,customers,sourceGeneration:r.source.sourceGeneration,observedAt:r.observedAt,from:r.scope.from,to:r.scope.to};
}
