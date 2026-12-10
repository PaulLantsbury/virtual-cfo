export type CashParagraphRejection='ineligible-facts'|'paragraph-shape'|'paragraph-too-short'|'paragraph-too-long'|'paragraph-format'|'numeric-tokens'|'current-period'|'prior-period'|'profit-binding'|'cash-direction-binding'|'supplier-amount-binding'|'supplier-scope'|'period-effect'|'possible-explanation'|'unknown-entries'|'dated-check'|'unsupported-language'|'word-limit'|'payment-claim'|'contradictory-claim';
export const CASH_PARAGRAPH_VALIDATOR_VERSION:'cash-paragraph-rules-v1';
export function cashModelParagraphRejection(value:unknown,facts:unknown):CashParagraphRejection|null;
export type CashModelDiagnostic={stage:'validation';rule:CashParagraphRejection;validatorVersion:'cash-paragraph-rules-v1';promptVersion:'cash-supplier-review-v1'}|{stage:'not-available'|'budget'|'configuration'|'expired'|'response'|'timeout'|'transport'}|{stage:'provider';status:number;code?:'invalid_api_key'|'insufficient_quota'|'rate_limit_exceeded'|'model_not_found'|'invalid_request_error'};
export type CashModelResult={state:'unavailable';reason:string}|{state:'generated';paragraph:string};
export interface CashInsightModel{generate(facts:unknown,expiresAt:string):Promise<CashModelResult>}
export interface CashModelOptions{enabled?:boolean;model?:string;promptVersion?:string;maxOutputTokens?:number;maxInputTokens?:number;deadlineMs?:number;inputRate?:number;outputRate?:number;budgetUsd?:number;getKey?:()=>string|undefined;transport?:typeof fetch;now?:()=>number;onDiagnostic?:(event:CashModelDiagnostic)=>void}
export function createCashInsightModel(options?:CashModelOptions):CashInsightModel;
export function eligibleCashModelFacts(facts:unknown):boolean;
export function validateCashModelParagraph(value:unknown,facts:unknown):string|null;
