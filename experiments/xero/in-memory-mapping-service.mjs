import {createHash} from 'node:crypto';
import {createMappingServiceModel} from './mapping-service-model.mjs';
export function createInMemoryXeroMappingService(options={}) {
 return createMappingServiceModel({...options,snapshotId:directory=>createHash('sha256').update(JSON.stringify({connectionId:directory.connectionId,retrievedAt:directory.retrievedAt,accounts:options.adapter?directory.accounts:directory.accounts.map(({id,name,type,status})=>({id,name,type,status}))})).digest('hex')});
}
