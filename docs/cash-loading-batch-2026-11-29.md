# Weekly Cash and loading performance — 29 November 2026

## Scope and current status

Focused prototype batch: restore weekly/Custom Cash and improve reporting request scheduling across the five existing pages. Staging remains the restored compact-controls release until a new exact website approval is applied. No redesign, database write/access change, provider/feed activation, AI model call or additional spending is included.

## Confirmed Cash defect and correction

The partial Cash composer required private opening/closing control-account manifest fields that the published monthly summary deliberately omits. A bounded read-only check confirmed their absence in both affected synthetic months. Earlier positive browser fixtures invented those fields, while the real SQL range tests stopped before composing the published cash summary. That test gap is now covered.

The correction uses the already validated monthly bank opening/closing balances and processor working-capital movement. It binds canonical dated offsets to those monthly roll-forwards, retaining source versions, hashes, timing reconciliation, signed penny arithmetic and the refusal of unsupported data. Monthly bank payments are never spread; the agreed calendar-day allocation applies only to the classified recurring monthly profit costs. No payload expansion or database change is needed.

Independent disposable two-year SQL and actual summary compiler checks reconcile the following results to the generator's dated bank journal:

| Period | Cash movement | Closing bank |
| --- | ---: | ---: |
| 28 September–4 October 2026 | −£28,923.94 | £283,874.48 |
| September–October 2026 | £28,989.86 | £301,632.59 |
| 5–11 October 2026 | £14,766.14 | £298,640.62 |
| 29 September–3 October 2026 | −£29,467.70 | £285,864.27 |

The failed week's EBITDA remains £2,115.62 and operating profit £2,069.80; neither is substituted for cash. Complete-month results are preserved. Newly rehashed inconsistent bank/processor movements, timing changes and negative unsettled funds are refused.

## Loading improvement and limits

Independent monthly reads can overlap through a shared browser-memory queue with at most two active reporting reads. Identical concurrent requests share work only for the exact user, request scope and credential; subscribers receive separate response objects. Cancellation stops only its subscriber until the last subscriber cancels. Successes and failures are not retained as a result cache, and no automatic retries or all-page bulk prefetching are added. Current figures, history, supplements and optional rule-based comparison use the same bounded scheduler.

A controlled Plan scheduling example reduced overlapping requests from fifteen to twelve. With a fictional twenty-millisecond response delay, three trials measured 250–252 ms before and 126–129 ms after, with at most two active reads in both cases. This is scheduling evidence, not a hosted speed claim. Remounts still recheck current evidence; some dependent Cash/Plan reads remain sequential. The initial selected report may still wait on its unchanged server-side validation.

One signed-in baseline observation of the unchanged staging site took approximately nine seconds for Profit's headline, and around twenty seconds for Cash's main figures. These include browser-control overhead and are not formal or repeatable benchmarks. Hosted before/after measurement remains a release gate. Do not advertise a percentage speedup from the controlled fixture.

## Verification and release gate

Verification passed: 49 focused client checks, 12 reporting API checks, the independent two-year SQL/real-summary regression (four periods), 18 existing browser scenarios and one additional actual-generated-data scenario across all five pages. Workspace typechecks and all three constituent builds passed. The existing browser checks were updated for the already released month-to-period label and for independently completing history rather than a brittle global loading-placeholder count; missing Cash still stays a dash and never borrows profit.

The newer local package runner refused the pre-existing shared dependency-directory links. The equivalent declared typecheck/build tasks were run directly against the existing locked dependencies, without reinstalling, changing dependencies or bypassing product checks. The exact candidate revision is recorded in the private approval and latest roadmap. Portable independent tests include `experiments/synthetic-company/history-cash-display-independent.test.mjs` and `artifacts/virtual-cfo/tests/reporting-real-source-browser.mjs`; these use disposable generated data and block external service requests.

Next: approve one exact source publication and website release, verify the failed week first, then all five pages, multi-month/Custom and loading/selection safety. Measure hosted loading, retain or restore the confirmed working website on acceptance failure, and record the actual outcome. No database capacity/password/permission change is needed. The previously approved overlap allowance stays unchanged.

The next milestone after calculation acceptance is the guarded ChatGPT wording layer, with the current rule-based briefing retained as default until reviewed and approved. Provider integrations remain separate; do not expand this release into those workstreams.
