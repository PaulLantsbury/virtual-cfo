import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSummaryDirectoryCapture} from './summary-directory-capture.mjs';
import {parseXeroAccountDirectory} from './account-discovery.mjs';
const account=(id,patch={})=>({AccountID:id,Name:'Fictional sales',Type:'REVENUE',Status:'ACTIVE',Code:'200',BankAccountNumber:'excluded',...patch});
test('capture retains actual codes with stable IDs, duplicate codes remain separate, legacy shape unchanged',()=>{
 const input={Accounts:[account('b'),account('a')]};const value=parseSummaryDirectoryCapture(input);
 assert.deepEqual(value.map(a=>a.id),['a','b']);assert.equal(value[0].code,'200');assert.equal(value.length,2);assert.ok(Object.isFrozen(value[0]));assert.ok(!JSON.stringify(value).includes('excluded'));assert.ok(!Object.hasOwn(parseXeroAccountDirectory(input)[0],'code'));
});
test('missing P&L codes/status, duplicate IDs, partial metadata and invalid bounds cannot become complete evidence',()=>{
 for(const payload of [{Accounts:[]},{Accounts:[account('a',{Code:null})]},{Accounts:[account('a',{Status:undefined})]},{Accounts:[account('a'),account('a')]},{Accounts:[account('a')],pagination:{page:1}},{Accounts:Array.from({length:1001},(_,i)=>account(String(i)))}])assert.throws(()=>parseSummaryDirectoryCapture(payload));
});
test('non-P&L missing code stays null, never fabricated; only sanitized account metadata leaves parser',()=>{
 const value=parseSummaryDirectoryCapture({Accounts:[account('bank',{Type:'BANK',Code:null}),account('archived',{Status:'ARCHIVED',Code:null})]});
 assert.ok(value.every(a=>a.code===null));assert.deepEqual(Object.keys(value[0]).sort(),['code','id','name','status','type']);
});
