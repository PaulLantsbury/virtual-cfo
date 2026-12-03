export type ObservedScope={storeId:string;currency:string;from:string;to:string};
export function validObservedScope(scope:unknown):boolean;
export function publicObservedRange(result:any,scope:ObservedScope):any;
export function createObservedSupplementService(db:any,auth:any,review:any,options?:{now?:()=>Date;dailyAdmission?:boolean}):{read(scope:ObservedScope,authorization:string):Promise<any>};
