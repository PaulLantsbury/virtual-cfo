import test from 'node:test';import assert from 'node:assert/strict';
import {createCashInsightModel,validateCashModelParagraph,eligibleCashModelFacts,cashModelParagraphRejection} from './cash-insight-model.mjs';
const facts={currency:'GBP',periods:{current:{from:'2026-10-01',operatingProfit:1039205,operatingCash:-2229026,workingCapital:{supplierCredit:-3324458},closingBank:100},previous:{from:'2026-09-01'}}};
const paragraph='In October 2026, the business made £10,392.05 profit before interest and tax, yet day-to-day trading used £22,290.26 of cash. Bills and other costs recorded as owed account for a £33,244.58 cash reduction in October’s breakdown, not a change from September 2026. Payments against earlier recorded costs could explain this, but the totals cannot identify the individual entries involved. Match the dated bills and other cost entries with their payments to see what sits behind the movement.';
const expiry='2099-01-01T00:00:00Z',config={enabled:true,model:'gpt-5.6-luna',promptVersion:'cash-supplier-review-v1',maxOutputTokens:800,maxInputTokens:16000,deadlineMs:15000,inputRate:0.20,outputRate:1.20,budgetUsd:0.01,getKey:()=> 'offline-fake-key'};
const response=()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({paragraph})}]}]})});
test('natural authored paragraph accepted; amount swaps, added advice, zero/opposite/negative bank refused',()=>{assert.equal(validateCashModelParagraph({paragraph},facts),paragraph);assert.equal(validateCashModelParagraph({paragraph:paragraph.replace('£10,392.05','£22,290.26')},facts),null);assert.equal(validateCashModelParagraph({paragraph:paragraph+' Borrow money.'},facts),null);for(const change of [{operatingCash:0},{operatingCash:1},{closingBank:-1},{workingCapital:{supplierCredit:0}}])assert.equal(eligibleCashModelFacts({...facts,periods:{...facts.periods,current:{...facts.periods.current,...change}}}),false);});
test('default off, missing configuration, expired and invalid clock never access key',async()=>{for(const opts of [{enabled:false},{model:undefined},{now:()=>NaN},{now:()=>Date.parse(expiry)}]){const m=createCashInsightModel({...config,...opts,getKey:()=>assert.fail('key access'),transport:()=>assert.fail('network')});assert.equal((await m.generate(facts,expiry)).state,'unavailable');}});
test('one attempt consumed before transport, concurrent request refused and rich schema request fixed',async()=>{let calls=0,release;const m=createCashInsightModel({...config,transport:async(url,options)=>{calls++;const b=JSON.parse(options.body);assert.equal(b.store,false);assert.equal(b.text.format.type,'json_schema');assert.equal(b.max_output_tokens,800);assert.ok(b.input[1].content.includes('supplierCredit'));await new Promise(r=>release=r);return response();}});const first=m.generate(facts,expiry);assert.equal((await m.generate(facts,expiry)).state,'unavailable');release();assert.equal((await first).state,'generated');assert.equal(calls,1);});
test('provider failure retains bounded diagnostics only and consumes attempt',async()=>{const diagnostics=[];const m=createCashInsightModel({...config,onDiagnostic:d=>diagnostics.push(d),transport:async()=>({ok:false,status:401,json:async()=>({error:{code:'invalid_api_key',message:'SECRET'}})})});assert.equal((await m.generate(facts,expiry)).state,'unavailable');assert.deepEqual(diagnostics[0],{stage:'provider',status:401,code:'invalid_api_key'});assert.equal((await m.generate(facts,expiry)).state,'unavailable');assert.doesNotMatch(JSON.stringify(diagnostics),/SECRET/);});
test('timeout consumes request; late response discarded',async t=>{t.mock.timers.enable({apis:['setTimeout']});let release;const m=createCashInsightModel({...config,transport:async()=>{await new Promise(r=>release=r);return response();}});const pending=m.generate(facts,expiry);t.mock.timers.tick(15000);assert.equal((await pending).reason,'timeout');release();assert.equal((await m.generate(facts,expiry)).state,'unavailable');});

test('bounded negative-cash draft rejects unsupported supplier pressure and opposite trading direction',()=>{
 assert.equal(validateCashModelParagraph({paragraph},facts),paragraph);
 for(const addition of [' Supplier pressure explains the movement.',' Trading generated cash overall.']){
  assert.equal(validateCashModelParagraph({paragraph:paragraph+addition},facts),null);
  assert.equal(validateCashModelParagraph({paragraph:paragraph.replace('Match the dated',addition.trim()+' Match the dated')},facts),null);
 }
});

const ruleCases=[
 ['paragraph-shape',{paragraph,extra:'PRIVATE-PROSE'}],
 ['paragraph-too-short',{paragraph:'PRIVATE-PROSE'}],
 ['paragraph-too-long',{paragraph:paragraph+' x'.repeat(1000)}],
 ['paragraph-format',{paragraph:paragraph+'<PRIVATE-PROSE>'}],
 ['numeric-tokens',{paragraph:paragraph+' 987654'}],
 ['current-period',{paragraph:paragraph.replace('October 2026','November 2026')}],
 ['prior-period',{paragraph:paragraph.replace('September 2026','August 2026')}],
 ['profit-binding',{paragraph:paragraph.replace('profit before interest and tax','revenue before interest and tax')}],
 ['cash-direction-binding',{paragraph:paragraph.replace('trading used','trading released')}],
 ['supplier-amount-binding',{paragraph:paragraph.replace('cash reduction','cash increase')}],
 ['supplier-scope',{paragraph:paragraph.replace('Bills and other costs recorded as owed','Supplier invoices')}],
 ['period-effect',{paragraph:paragraph.replace('not a change from','a change from')}],
 ['possible-explanation',{paragraph:paragraph.replace('could explain this','explain this')}],
 ['unknown-entries',{paragraph:paragraph.replace('cannot identify the individual entries','identify all entries')}],
 ['dated-check',{paragraph:paragraph.replace('Match the dated bills','Read the dated bills')}],
 ['unsupported-language',{paragraph:paragraph+' Borrow money.'}],
 ['word-limit',{paragraph:paragraph+' note'.repeat(60)}],
 ['payment-claim',{paragraph:paragraph+' The business paid its bills late.'}],
 ['contradictory-claim',{paragraph:paragraph+' Supplier pressure explains the movement.'}],
];
test('each unchanged rejection branch returns one fixed first-failing code',()=>{
 assert.equal(cashModelParagraphRejection({paragraph},{}),'ineligible-facts');
 assert.equal(validateCashModelParagraph({paragraph},{}),null);
 for(const [rule,value]of ruleCases){assert.equal(cashModelParagraphRejection(value,facts),rule,rule);assert.equal(validateCashModelParagraph(value,facts),null);}
 assert.equal(cashModelParagraphRejection({paragraph},facts),null);assert.equal(validateCashModelParagraph({paragraph},facts),paragraph);
});
test('validation diagnostics disclose only fixed rule and versions, never output, facts or fake credentials',async()=>{
 for(const [rule,value]of ruleCases){const events=[];const m=createCashInsightModel({...config,getKey:()=> 'PRIVATE-FAKE-KEY',onDiagnostic:event=>events.push(event),transport:async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]})})});
 assert.deepEqual(await m.generate(facts,expiry),{state:'unavailable',reason:'validation'});
 assert.deepEqual(events,[{stage:'validation',rule,validatorVersion:'cash-paragraph-rules-v1',promptVersion:'cash-supplier-review-v1'}]);
 assert.doesNotMatch(JSON.stringify(events),/PRIVATE|987654|1039205|10,392|paragraph"|Authorization|facts|input/);
 }
});
