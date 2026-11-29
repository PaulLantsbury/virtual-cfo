# Plan loading batch — 29 November 2026

## Scope and cause

Prepared on top of the accepted catalogue/loading release. Plan still waited for three separately read customer/acquisition summaries. Those summaries require overlapping financial dependency checks, including the mature cohort's earlier months. The same months were reconstructed repeatedly in different transactions. No validation is being removed because Plan happens to use first-order inputs.

The new Plan-specific read accepts exactly three consecutive complete months and their exact financial versions. One fresh authenticated, member-authorised, read-only repeatable-read transaction reads all three summaries. Its private request-local map reuses only canonical financial results for the exact company, currency, period, edition and version inside that snapshot. Failed results are not retried. Common contract/store metadata is reused through the canonical reader's existing trusted context; per-month source and correction validation still runs.

All original monthly envelopes and mature dependency checks remain. The map is never accepted from a browser, returned in an API response, persisted or shared between requests. A new request rechecks membership and current source state. No database migration, grant or credential change is required. Ordinary Cash and acquisition readers retain their behavior.

## Browser behavior

Plan sends one bounded GET to `/api/supplemental-reporting/plan-baseline`, through the existing two-active reporting-read queue. There is no fallback to three separate reads. Both API and client bind the exact ordered three selections, company, currency and edition. Supported monthly payloads are unchanged; unavailable months keep their own diagnosis and other accepted months remain inspectable. A complete model is withheld unless all inputs pass. Errors are bounded and private service text is not exposed. Cancellation and stale/user/company/version guards remain.

The route is provided only through the existing optional supplemental runtime. No new hosting service, flag, provider connection, model call or spending is included. Page design, calculation rules, selected-date sharing and future scenario assumptions are unchanged.

## Independent proof

Actual two-year generated financial data, actual acquisition/economics summaries and the canonical reader were used to compare the old three-read path with the batch. Entire monthly DTOs, reviewed Plan inputs and full default conditional projections are identical.

| Starting evidence | Separate SQL calls | Batch SQL calls | Local separate time | Local batch time |
| --- | ---: | ---: | ---: | ---: |
| July–September | 116 | 74 | about 1.84 s | about 1.38 s |
| August–October | 194 | 85 | about 3.26 s | about 1.65 s |

These are disposable local database measurements, not hosted speed or a proportional loading-time promise. The latest baseline fully reconstructs seven unique financial months instead of fourteen repeated reads. A shared contract-metadata SELECT counter in private evidence is not a count of canonical month validations; all required month checks remain.

Default conditional three-month Plan results remain £18,915.0508064516 from July–September evidence and £25,575.2435483871 from August–October evidence. These are unchanged model outputs, not historical quarter actuals, forecasts or promised improvement. Actual generated envelopes pass the real API response validator and display the rounded results correctly. The historical 28 September–4 October selection still uses July–September; no later month is substituted.

Verification passed: 25 backend tests (16 existing plus nine batch/compatibility cases), eight supplemental API tests, 31 planning/queue tests, the independent portable two-year regression and 13 focused independent browser scenarios covering Plan/Cash and all-five-page range/navigation. Full workspace typechecks and all three builds pass. Existing locked dependencies were used directly because the newer local package runner refuses the pre-existing shared dependency links; no reinstall or product-check workaround occurred.

Portable real-source gate: `experiments/synthetic-company/plan-batch-actual-source.test.mjs`. It checks exact DTO/model equality, SQL bounds, one authorised transaction, denied membership before sources, stale versions and fresh dependency withdrawal. Browser fixtures now speak the batch contract and refuse old single-read fallback; fixture updates are testing adapters, not page design changes.

## Release and remaining work

Staging remains unchanged until owner approval for an exact source publication and website/API release. After approval, verify actual client/startup/health, Plan's supported baseline and unchanged assumptions/diagnostics for October and the historical week. Measure baseline readiness separately from background chart completion and server request timing. Confirm weekly/multi-month/Custom Cash, five-page shared dates and reload/stale behavior. Retain or restore the current accepted version if checks fail; do not retry a failed deployment or widen scope under the same decision.

A live speed improvement must be measured, not inferred from fewer database calls. Detailed canonical reads and background history still have costs; report any remaining delay honestly. Keep the current rule-based CFO briefing as default. AI wording and provider work remain separate milestones. No live database write/access/provider/feed/model/production/spending change is part of this package.
