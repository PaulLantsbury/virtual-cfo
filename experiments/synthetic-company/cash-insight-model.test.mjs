import test from 'node:test';import assert from 'node:assert/strict';
import {createCashInsightModel,validateCashModelParagraph,eligibleCashModelFacts,cashModelParagraphRejection,cashModelFactualOpening} from './cash-insight-model.mjs';
const facts={currency:'GBP',periods:{current:{from:'2026-10-01',operatingProfit:1039205,operatingCash:-2229026,workingCapital:{supplierCredit:-3324458},closingBank:100},previous:{from:'2026-09-01'}}};
const tail={conditionalExplanation:'A payment can reduce cash without reducing profit again when the cost was recorded earlier.',unknownAndCheck:'The totals cannot confirm which payments explain this movement; match the dated bills and other cost entries to their payments.'};
const expiry='2099-01-01T00:00:00Z',config={enabled:true,model:'gpt-5.6-luna',promptVersion:'cash-private-draft-v1',maxOutputTokens:800,maxInputTokens:16000,deadlineMs:15000,inputRate:0.20,outputRate:1.20,budgetUsd:0.01,getKey:()=> 'offline-fake-key'};
const response=()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(tail)}]}]})});
test('application owns dynamic complete opening; two authored tails replace control tail with one check',()=>{
 for(const value of [tail,{conditionalExplanation:'This can happen when bills or other costs are paid after they were recorded.',unknownAndCheck:'The totals cannot confirm that explanation; match the dated bills and other cost entries to their payments to see what happened.'}]){
 assert.equal(cashModelParagraphRejection(value,facts),null);const text=validateCashModelParagraph(value,facts);assert.equal(text,cashModelFactualOpening(facts)+' '+value.conditionalExplanation+' '+value.unknownAndCheck);assert.equal((text.match(/match/gi)??[]).length,1);assert.equal(text.split(/\s+/).length,82);
 }
 const changed=structuredClone(facts);changed.periods.current.operatingProfit=123456;assert.match(cashModelFactualOpening(changed),/£1,234.56/);assert.doesNotMatch(cashModelFactualOpening(changed),/£10,392.05/);
});
test('zero/opposite/negative bank and changed currency or periods remain ineligible',()=>{
 for(const change of [{operatingCash:0},{operatingCash:1},{operatingProfit:0},{closingBank:-1},{workingCapital:{supplierCredit:0}},{from:'2026-11-01'}]){const f={...facts,periods:{...facts.periods,current:{...facts.periods.current,...change}}};assert.equal(eligibleCashModelFacts(f),false);assert.equal(validateCashModelParagraph(tail,f),null);}
 for(const f of [{...facts,currency:'USD'},{...facts,periods:{...facts.periods,previous:{from:'2026-08-01'}}}])assert.equal(validateCashModelParagraph(tail,f),null);
});
test('default off, missing configuration, expired and invalid clock never access key',async()=>{for(const opts of [{enabled:false},{model:undefined},{now:()=>NaN},{now:()=>Date.parse(expiry)}]){const m=createCashInsightModel({...config,...opts,getKey:()=>assert.fail('key access'),transport:()=>assert.fail('network')});assert.equal((await m.generate(facts,expiry)).state,'unavailable');}});
test('one attempt consumed before transport, concurrent request refused and rich schema request fixed',async()=>{let calls=0,release;const m=createCashInsightModel({...config,transport:async(url,options)=>{calls++;const b=JSON.parse(options.body);assert.equal(b.store,false);assert.equal(b.text.format.type,'json_schema');assert.equal(b.max_output_tokens,800);assert.ok(b.input[1].content.includes('supplierCredit'));await new Promise(r=>release=r);return response();}});const first=m.generate(facts,expiry);assert.equal((await m.generate(facts,expiry)).state,'unavailable');release();assert.equal((await first).state,'generated');assert.equal(calls,1);});
test('provider failure retains bounded diagnostics only and consumes attempt',async()=>{const diagnostics=[];const m=createCashInsightModel({...config,onDiagnostic:d=>diagnostics.push(d),transport:async()=>({ok:false,status:401,json:async()=>({error:{code:'invalid_api_key',message:'SECRET'}})})});assert.equal((await m.generate(facts,expiry)).state,'unavailable');assert.deepEqual(diagnostics[0],{stage:'provider',status:401,code:'invalid_api_key'});assert.equal((await m.generate(facts,expiry)).state,'unavailable');assert.doesNotMatch(JSON.stringify(diagnostics),/SECRET/);});
test('timeout consumes request; late response discarded',async t=>{t.mock.timers.enable({apis:['setTimeout']});let release;const m=createCashInsightModel({...config,transport:async()=>{await new Promise(r=>release=r);return response();}});const pending=m.generate(facts,expiry);t.mock.timers.tick(15000);assert.equal((await pending).reason,'timeout');release();assert.equal((await m.generate(facts,expiry)).state,'unavailable');});


const mutations=[
 ['old full paragraph',{paragraph:cashModelFactualOpening(facts)}],['extra field',{...tail,paragraph:'PRIVATE'}],['empty',{...tail,unknownAndCheck:''}],
 ...['£100','one thousand pounds','two payments','half the amount','October','in May','2026','<b>hi</b>','https://bad.invalid','\nPRIVATE'].map(extra=>[extra,{...tail,conditionalExplanation:tail.conditionalExplanation.slice(0,-1)+' '+extra+'.'}]),
 ['duplicate check',{...tail,conditionalExplanation:'A payment can reduce cash when the cost was recorded earlier; match the dated bills to payments.'}],
 ['disconnected advice',{...tail,unknownAndCheck:tail.unknownAndCheck+' Borrow money.'}],
 ['unsupported cause',{...tail,conditionalExplanation:'Supplier pressure may explain costs recorded earlier.'}],
 ['opposite cash',{...tail,conditionalExplanation:'Trading generated cash when costs were recorded earlier and payments may explain it.'}],
 ['certain cause',{...tail,conditionalExplanation:'A payment reduced cash because the cost was recorded earlier.'}],
 ['missing unknown',{...tail,unknownAndCheck:'Match the dated bills and other cost entries to their payments.'}],
 ['narrow check',{...tail,unknownAndCheck:'The totals cannot confirm which payments explain this; match supplier invoices to payments.'}],
 ['word ceiling',{...tail,unknownAndCheck:tail.unknownAndCheck.slice(0,-1)+' useful'.repeat(50)+'.'}],
];
test('strict tail rejects malformed, quantitative, dated, duplicated and unsupported authored cases',()=>{for(const [label,value]of mutations)assert.equal(validateCashModelParagraph(value,facts),null,label);});
test('tail failures disclose only fixed rule/version metadata and preserve app fallback outcome',async()=>{
 for(const [label,value]of mutations){const events=[];const model=createCashInsightModel({...config,onDiagnostic:e=>events.push(e),transport:async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]})})});assert.deepEqual(await model.generate(facts,expiry),{state:'unavailable',reason:'validation'},label);assert.deepEqual(events,[{stage:'validation',rule:cashModelParagraphRejection(value,facts),validatorVersion:'cash-private-draft-rules-v4',promptVersion:'cash-private-draft-v1'}]);assert.doesNotMatch(JSON.stringify(events),/PRIVATE|£|conditionalExplanation|unknownAndCheck/);}
});

test('conditional meaning refuses reversed cash/profit, company assertions and temporal or quantified additions',()=>{
 for(const e of ['A payment can increase cash when the cost was recorded earlier.','A payment can reduce profit again when the cost was recorded earlier.',tail.conditionalExplanation.replace('.',', and the company paid its bills.'),tail.conditionalExplanation.replace('.',', as suppliers demanded payment.'),tail.conditionalExplanation.replace('.',' during May.'),tail.conditionalExplanation.replace('A payment','Several payments')])assert.equal(validateCashModelParagraph({...tail,conditionalExplanation:e},facts),null,e);
 const varied={conditionalExplanation:'Cash may leave when previously recorded bills or other costs are paid, without reducing profit again.',unknownAndCheck:'The summary cannot establish which payments account for this movement; compare the dated bills and other cost entries with their matching payments.'};assert.ok(validateCashModelParagraph(varied,facts));
});
test('raw duplicate keys including escaped key spelling are rejected before composition',async()=>{
 for(const key of ['conditionalExplanation','conditional\\u0045xplanation']){const raw='{'+JSON.stringify('conditionalExplanation')+':"unsafe",'+JSON.stringify(tail).slice(1).replace('conditionalExplanation',key);const events=[];const model=createCashInsightModel({...config,onDiagnostic:e=>events.push(e),transport:async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:raw}]}]})})});assert.equal((await model.generate(facts,expiry)).state,'unavailable');assert.equal(events[0].rule,'tail-shape');}
});

const variedPrivateControls=[
 {conditionalExplanation:'If costs had already been recorded, settling them could use cash without reducing profit again.',unknownAndCheck:'The totals do not show whether that happened; compare the dates on the bills and other cost entries with their payment dates.'},
 {conditionalExplanation:'Profit can include a cost before cash leaves to pay it, so paying a recorded bill later may help explain the gap.',unknownAndCheck:'The summary cannot identify the payments involved; trace the dated bills and other cost entries to their payments to check that timing.'},
 {conditionalExplanation:'An amount owed can stay unpaid after its cost enters profit; paying it later may reduce cash without a fresh cost.',unknownAndCheck:'These totals cannot establish that explanation; match the dated bills and other cost entries to the payments that settled them.'}
];
test('three varied authored private drafts route without a finite sentence template and preserve the owned opening',()=>{
 for(const value of variedPrivateControls){assert.equal(cashModelParagraphRejection(value,facts),null);const composed=validateCashModelParagraph(value,facts);assert.equal(composed,cashModelFactualOpening(facts)+' '+value.conditionalExplanation+' '+value.unknownAndCheck);assert.ok(composed.split(/\s+/).length<=120);}
});
test('known whole-field quantity, payment-assertion and opposite cash additions remain rejected',()=>{
 const values=[{...tail,conditionalExplanation:tail.conditionalExplanation.replace('A payment','A dozen payments')},{...tail,unknownAndCheck:tail.unknownAndCheck.replace('.',', because all bills were paid.')},{...tail,conditionalExplanation:tail.conditionalExplanation.replace('.',', and cash rose as a result.')}];
 for(const value of values)assert.equal(validateCashModelParagraph(value,facts),null);
});

test('additional factual adjunct clauses are rejected locally while three varied hypotheses and checks remain routable',()=>{
 for(const field of ['conditionalExplanation','unknownAndCheck'])for(const clause of [', and every bill was settled',', as creditors insisted',', while an abundance of payments occurred']){
  const value={...tail,[field]:tail[field].replace('.',clause+'.')};assert.equal(cashModelParagraphRejection(value,facts),'adjunct-assertion');assert.equal(validateCashModelParagraph(value,facts),null);
 }
 for(const value of variedPrivateControls)assert.ok(validateCashModelParagraph(value,facts));
});

test('one possible explanation and apostrophe variants preserve nonquantitative meaning without exempting quantities',()=>{
 const e='One possible explanation is that costs had already been recorded, so settling them could use cash without reducing profit again.';
 const u='The totals do not show whether that happened; compare the dates on the bills and other cost entries with their payment dates.';
 for(const contraction of ["can't",'can’t',"don't",'don’t']){const value={conditionalExplanation:e,unknownAndCheck:u.replace('do not',contraction)};assert.equal(cashModelParagraphRejection(value,facts),null);assert.equal(validateCashModelParagraph(value,facts),cashModelFactualOpening(facts)+' '+e+' '+value.unknownAndCheck);}
 for(const extra of ['one bill','one payment','one possible explanation'])assert.equal(cashModelParagraphRejection({conditionalExplanation:e.replace('.',', involving '+extra+'.'),unknownAndCheck:u},facts),'tail-quantity');
 for(const extra of ['one bill','one payment','one possible explanation'])assert.equal(cashModelParagraphRejection({conditionalExplanation:e,unknownAndCheck:u.replace('.',', including '+extra+'.')},facts),'tail-quantity');
});

const lexicalEquivalents=[
 'A payment can reduce cash without counting the same cost twice when the cost was recorded earlier.',
 'A payment can reduce cash without double counting the cost when the cost was recorded earlier.',
 'A payment can reduce cash without double-counting the cost when the cost was recorded earlier.',
 'This may happen when bills or other costs are paid after they were recorded.'
];
test('reviewed accounting idioms and modal complement route with exact original output preserved',()=>{
 for(const conditionalExplanation of lexicalEquivalents){const value={...tail,conditionalExplanation};assert.equal(cashModelParagraphRejection(value,facts),null);assert.equal(validateCashModelParagraph(value,facts),cashModelFactualOpening(facts)+' '+conditionalExplanation+' '+tail.unknownAndCheck);}
});
test('idiom exemptions are single-use explanation-only and preserve quantity and calendar neighbors',()=>{
 for(const field of ['conditionalExplanation','unknownAndCheck'])for(const extra of ['double the cash','twice the payments','one bill','without double counting the cost','without counting the same cost twice']){
  const base={...tail,conditionalExplanation:lexicalEquivalents[0].replace('without counting the same cost twice','without double counting the cost and without counting the same cost twice')};
  const value={...base,[field]:base[field].replace('.',', '+extra+'.')};assert.equal(cashModelParagraphRejection(value,facts),'tail-quantity');
 }
 for(const phrase of ['this May','this May payment','in May','during May'])for(const field of ['conditionalExplanation','unknownAndCheck']){const value={...tail,[field]:tail[field].replace('.',', '+phrase+'.')};assert.equal(cashModelParagraphRejection(value,facts),'tail-date-context');}
});
test('lexical diagnostics are deterministic fixed categories only, with no matched material',async()=>{
 const cases=[['tail-digits','£123SECRET'],['tail-currency','sterling'],['tail-quantity','twice'],['tail-date-word','December'],['tail-date-context','during May']];
 for(const [rule,extra]of cases){const value={...tail,conditionalExplanation:tail.conditionalExplanation.replace('.',', '+extra+'.')},events=[];
 const model=createCashInsightModel({...config,onDiagnostic:e=>events.push(e),transport:async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]})})});
 assert.deepEqual(await model.generate(facts,expiry),{state:'unavailable',reason:'validation'});assert.deepEqual(events,[{stage:'validation',rule,validatorVersion:'cash-private-draft-rules-v4',promptVersion:'cash-private-draft-v1'}]);assert.ok(!JSON.stringify(events).includes(extra));assert.doesNotMatch(JSON.stringify(events),/SECRET|conditionalExplanation|unknownAndCheck|matched|position|count/);
 }
});

const lexicalRejected=[
 ['tail-digits',tail.conditionalExplanation.replace('the cost','1 cost')],
 ['tail-currency',tail.conditionalExplanation.replace('the cost','a cost in pounds')],
 ['tail-quantity',tail.conditionalExplanation.replace('the cost','one cost')],
 ['tail-date-word',tail.conditionalExplanation.replace('the cost','the October cost')],
 ['tail-date-context',tail.conditionalExplanation.replace('earlier','earlier in May')]
];
const mockTailTransport=value=>async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]})});
test('diagnostic display is opt-in, lexical-only, still rejected and never changes normal validation',async()=>{
 for(const [reason,conditionalExplanation]of lexicalRejected){const value={...tail,conditionalExplanation};assert.equal(validateCashModelParagraph(value,facts),null);assert.equal(cashModelParagraphRejection(value,facts),reason);
 for(const enabled of [undefined,false,true]){const events=[],model=createCashInsightModel({...config,rejectedDiagnosticEnabled:enabled,onDiagnostic:e=>events.push(e),transport:mockTailTransport(value)}),result=await model.generate(facts,expiry);
 if(enabled===true){assert.deepEqual(result,{state:'rejected-diagnostic',reason,paragraph:cashModelFactualOpening(facts)+' '+conditionalExplanation+' '+tail.unknownAndCheck});assert.ok(result.paragraph.length<=1800);}else assert.deepEqual(result,{state:'unavailable',reason:'validation'});
 assert.deepEqual(events,[{stage:'validation',rule:reason,validatorVersion:'cash-private-draft-rules-v4',promptVersion:'cash-private-draft-v1'}]);assert.equal((await model.generate(facts,expiry)).state,'unavailable');}
 }
});
test('rejected diagnostic custody refuses malformed, empty, oversized and non-plain text',async()=>{
 const base={...tail,conditionalExplanation:lexicalRejected[0][1]};
 const cases=[{...base,extra:'private'},{...base,unknownAndCheck:''},{...base,conditionalExplanation:base.conditionalExplanation+'<b>x</b>'},{...base,conditionalExplanation:base.conditionalExplanation.replace('.',', https://bad.invalid.')},{...base,conditionalExplanation:base.conditionalExplanation+' x'.repeat(900)},...['\n','\r','\u202e','\u2066','\u200b','\u2028','\u2029'].map(control=>({...base,conditionalExplanation:base.conditionalExplanation.replace('.',control+'.')}))];
 for(const value of cases){const model=createCashInsightModel({...config,rejectedDiagnosticEnabled:true,transport:mockTailTransport(value)});assert.equal((await model.generate(facts,expiry)).state,'unavailable');}
 const accepted=createCashInsightModel({...config,rejectedDiagnosticEnabled:true,transport:mockTailTransport(tail)});assert.equal((await accepted.generate(facts,expiry)).state,'generated');
});
test('structurally bounded lexical-first wrong meaning is captured only as rejected diagnostic, never accepted',async()=>{
 const base={...tail,conditionalExplanation:lexicalRejected[0][1]};
 const cases=[{...base,conditionalExplanation:base.conditionalExplanation.replace('.',', and cash rose as a result.')},{...base,conditionalExplanation:base.conditionalExplanation.replace('.',', borrow money.')},{...base,conditionalExplanation:base.conditionalExplanation.replace('.',', and the company paid its bills.')},{...base,unknownAndCheck:'Match the dated bills and other cost entries to their payments.'},{conditionalExplanation:'1 payment proves everything. This is incorrect.',unknownAndCheck:'No useful check.'},{conditionalExplanation:'1 '+('word '.repeat(85)),unknownAndCheck:'wrong '.repeat(85)}];
 for(const value of cases){assert.equal(validateCashModelParagraph(value,facts),null);assert.equal(cashModelParagraphRejection(value,facts),'tail-digits');const events=[],model=createCashInsightModel({...config,rejectedDiagnosticEnabled:true,onDiagnostic:e=>events.push(e),transport:mockTailTransport(value)});const result=await model.generate(facts,expiry);assert.deepEqual(result,{state:'rejected-diagnostic',reason:'tail-digits',paragraph:cashModelFactualOpening(facts)+' '+value.conditionalExplanation+' '+value.unknownAndCheck});assert.ok(result.paragraph.length<=1800);assert.deepEqual(events,[{stage:'validation',rule:'tail-digits',validatorVersion:'cash-private-draft-rules-v4',promptVersion:'cash-private-draft-v1'}]);}
});
test('diagnostic eligibility never escapes expiry after transport',async()=>{
 let clock=Date.parse('2026-12-11T12:00:00Z');const ends='2026-12-11T12:01:00Z',value={...tail,conditionalExplanation:lexicalRejected[2][1]};
 const model=createCashInsightModel({...config,rejectedDiagnosticEnabled:true,now:()=>clock,transport:async(...args)=>{clock=Date.parse(ends);return mockTailTransport(value)(...args);}});assert.deepEqual(await model.generate(facts,ends),{state:'unavailable',reason:'expired'});
});
