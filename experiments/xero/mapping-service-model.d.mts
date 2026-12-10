import type {DirectoryAccount,SummaryCommand,SummaryView,summaryMappingAdapter} from './summary-mapping-adapter.ts';
export type MappingScope={storeId:string;connectionId:string};
export type MappingDirectory=Readonly<MappingScope&{tenantId:string;retrievedAt:string;revision:string;previousVersionId:string|null;accounts:readonly DirectoryAccount[]}>;
export type SummaryModel={
 readDirectory(context:{userId:string},scope:MappingScope):MappingDirectory;
 confirmMapping(context:{userId:string},command:SummaryCommand):SummaryView;
 readCurrentMapping(context:{userId:string},scope:MappingScope&{asOf?:string}):SummaryView|null;
 readMappingHistory(context:{userId:string},scope:MappingScope):readonly SummaryView[];
 recordDirectorySnapshot(directory:{connectionId:string;retrievedAt:string;accounts:readonly DirectoryAccount[]}):unknown;
 inspect():unknown;
};
export function createMappingServiceModel(options:{memberships:{userId:string;storeId:string;role:string}[];connections:{id:string;storeId:string;tenantId:string}[];directories:{connectionId:string;retrievedAt:string;accounts:readonly DirectoryAccount[]}[];now:()=>string;adapter:typeof summaryMappingAdapter;snapshotId:(directory:unknown)=>string}):SummaryModel;
