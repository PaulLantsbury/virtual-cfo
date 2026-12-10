import {createMappingServiceModel} from '../../../../experiments/xero/mapping-service-model.mjs';
import {summaryMappingAdapter} from '../../../../experiments/xero/summary-mapping-adapter.ts';
import {DEMO_ACCOUNTS} from './xeroMappingPrototype';
import type {MappingPort} from './xeroMappingJourney';
export const fixtureScope={storeId:'10000000-0000-4000-8000-000000000001',connectionId:'20000000-0000-4000-8000-000000000001'};
/** Disposable fictional server model. No fetch, credentials, persistence or real identity. */
const model=createMappingServiceModel({memberships:[{userId:'fictional-owner',storeId:fixtureScope.storeId,role:'owner'}],connections:[{id:fixtureScope.connectionId,storeId:fixtureScope.storeId,tenantId:'fictional-tenant'}],directories:[{connectionId:fixtureScope.connectionId,retrievedAt:'2026-12-10T00:00:00Z',accounts:DEMO_ACCOUNTS}],adapter:summaryMappingAdapter,now:()=> '2026-12-10T12:00:00Z',snapshotId:d=>JSON.stringify(d)});
const context={userId:'fictional-owner'};
export const fixturePort:MappingPort={directory:async scope=>model.readDirectory(context,scope),history:async scope=>model.readMappingHistory(context,scope),confirm:async command=>model.confirmMapping(context,command)};
export const fixtureCodes=Object.fromEntries(DEMO_ACCOUNTS.map(a=>[a.id,a.code]));
