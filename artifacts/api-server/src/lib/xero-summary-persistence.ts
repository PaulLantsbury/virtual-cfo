import type {SummaryCommand} from './xero-summary-mapping-adapter.ts';

/** Transport supplies the verified user's JWT, never a service credential or caller owner flag. */
export type SummaryMappingRpc=(name:string,args:Record<string,unknown>)=>Promise<unknown>;
export function createXeroSummaryPersistence(rpc:SummaryMappingRpc){
  return Object.freeze({
    directory:(storeId:string,connectionId:string|null)=>rpc('xero_summary_mapping_directory',{p_store_id:storeId,p_connection_id:connectionId}),
    history:(storeId:string,connectionId:string)=>rpc('xero_summary_mapping_history',{p_store_id:storeId,p_connection_id:connectionId}),
    confirm:(command:SummaryCommand)=>rpc('xero_summary_mapping_confirm',{p_store_id:command.storeId,p_connection_id:command.connectionId,p_effective_from:command.effectiveFrom,p_mapping:command.mapping}),
  });
}
