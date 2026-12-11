export type CashLexicalRejection='tail-digits'|'tail-currency'|'tail-quantity'|'tail-date-word'|'tail-date-context';
export type CashParagraphRejection='ineligible-facts'|'tail-shape'|'tail-length'|'tail-format'|'tail-digits'|'tail-currency'|'tail-quantity'|'tail-date-word'|'tail-date-context'|'tail-sentences'|'conditional-mechanism'|'unknown-entries'|'dated-check'|'duplicate-check'|'unsupported-language'|'payment-claim'|'contradictory-claim'|'paragraph-limit'|'adjunct-assertion';
export const CASH_PARAGRAPH_VALIDATOR_VERSION:'cash-private-draft-rules-v4';
export function cashModelParagraphRejection(value:unknown,facts:unknown):CashParagraphRejection|null;
export type CashModelDiagnostic={stage:'validation';rule:CashParagraphRejection;validatorVersion:'cash-private-draft-rules-v4';promptVersion:'cash-private-draft-v1'}|{stage:'not-available'|'budget'|'configuration'|'expired'|'response'|'timeout'|'transport'}|{stage:'provider';status:number;code?:'invalid_api_key'|'insufficient_quota'|'rate_limit_exceeded'|'model_not_found'|'invalid_request_error'};
export type CashModelResult={state:'unavailable';reason:string}|{state:'generated';paragraph:string}|{state:'rejected-diagnostic';paragraph:string;reason:CashLexicalRejection};
export interface CashInsightModel{generate(facts:unknown,expiresAt:string):Promise<CashModelResult>}
export interface CashModelOptions{rejectedDiagnosticEnabled?:boolean;enabled?:boolean;model?:string;promptVersion?:string;maxOutputTokens?:number;maxInputTokens?:number;deadlineMs?:number;inputRate?:number;outputRate?:number;budgetUsd?:number;getKey?:()=>string|undefined;transport?:typeof fetch;now?:()=>number;onDiagnostic?:(event:CashModelDiagnostic)=>void}
export function createCashInsightModel(options?:CashModelOptions):CashInsightModel;
export function eligibleCashModelFacts(facts:unknown):boolean;
export function validateCashModelParagraph(value:unknown,facts:unknown):string|null;

export function cashModelFactualOpening(facts:unknown):string|null;
