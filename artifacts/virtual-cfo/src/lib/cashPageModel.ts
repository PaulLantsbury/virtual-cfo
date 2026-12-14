/** Display arithmetic only; callers supply already authenticated, reconciled evidence. */
export function cashConversion(ebitda:number|null,cash:number|null){
 if(ebitda===null||cash===null||!Number.isSafeInteger(ebitda)||!Number.isSafeInteger(cash))return {gap:null,gapShare:null,conversion:null};
 const gap=ebitda-cash;
 return {gap:Number.isSafeInteger(gap)?gap:null,gapShare:ebitda>0?gap/ebitda:null,conversion:ebitda>0?cash/ebitda:null};
}
export function cashInvestigations(evidence:any){
 if(!evidence?.workingCapital)return [];
 const w=evidence.workingCapital;
 return [
 {key:'stock',title:'Review the stock movement with supplier credit',amount:-w.stock,link:'#cash-stock',detail:'Check stock records and supplier timing before changing orders. This cash effect is not an available saving.'},
 {key:'debtors',title:'Check customer payment timing',amount:-w.debtors,link:'#cash-debtors',detail:'Check the movement against invoices and receipts. Overdue amounts and recovery dates are not established.'},
 {key:'providerSettlements',title:'Reconcile provider settlement timing',amount:-w.providerSettlements,link:'#cash-provider',detail:'Compare settlement records with bank receipts. Unsettled funds are separate from bank cash; no failed payout is inferred.'},
 {key:'supplierCredit',title:'Review supplier and accrued-credit payments',amount:-w.supplierCredit,link:'#cash-stock',detail:'Check which recorded bills and accrued costs were paid. The movement alone does not prove a cause.'},
 {key:'other',title:'Check other operating timing movements',amount:-w.other,link:'#cash-working-other',detail:'Reconcile the supported VAT and payroll working-capital movement; do not count it again as an expense.'},
 ].filter(x=>Number.isSafeInteger(x.amount)&&x.amount>0).sort((a,b)=>b.amount-a.amount||a.key.localeCompare(b.key)).slice(0,3);
}
export function matchedCashPoint(month:any,cashMonths:readonly any[]){
 const s=month.selection;
 return cashMonths.find(c=>c.cash.scope.storeId===s.storeId&&c.cash.scope.currency===s.currency&&c.cash.scope.timezone===s.timezone&&c.cash.scope.from===s.period.from&&c.cash.scope.to===s.period.to&&c.financialVersionId===s.versionId)?.cash.operatingCash??null;
}
