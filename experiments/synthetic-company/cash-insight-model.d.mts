export type CashModelResult={state:'unavailable';reason:string}|{state:'generated';paragraph:string};
export interface CashInsightModel{generate(facts:unknown,expiresAt:string):Promise<CashModelResult>}
export interface CashModelOptions{enabled?:boolean;model?:string;promptVersion?:string;maxOutputTokens?:number;maxInputTokens?:number;deadlineMs?:number;inputRate?:number;outputRate?:number;budgetUsd?:number;getKey?:()=>string|undefined;transport?:typeof fetch;now?:()=>number;onDiagnostic?:(event:{stage:string;status?:number;code?:string})=>void}
export function createCashInsightModel(options?:CashModelOptions):CashInsightModel;
export function eligibleCashModelFacts(facts:unknown):boolean;
export function validateCashModelParagraph(value:unknown,facts:unknown):string|null;
