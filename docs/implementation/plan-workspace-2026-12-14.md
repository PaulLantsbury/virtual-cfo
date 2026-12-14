# Plan — single connected workspace, scoped UI delivery

Prepared from the last verified website source `1c3ab60cb03e481b0f784adc8c44eb5a951cf35d` against the owner-approved 11 December single-workspace entry and Plan Flow/Concept images. This is local UI preparation only. No shared service, database, provider, scheduler, access, publication, activation or model call is included.

## Important delivery boundary

The coordinator explicitly chose to preserve the existing checked three-month baseline and existing conditional model for this UI-only batch. The three documented v11 methods cannot safely consume that baseline with the current source fields. They remain visible as **Needs assumptions / more detail is needed**, with no calculation or fixture replacement. This is **not complete delivery of the original three-method modelling requirements**. The current conditional model remains usable independently and is never presented as one of those three methods.

The accepted baseline is weighted 1:2:3 daily economics from three exact contiguous reviewed months, scaled to 30 days. It contains net turnover, combined contribution/costs, advertising, overheads and matched first-customer economics. The original methods require original pre-refund product AOV, fixed refund events, returned-stock cost recovery, separate delivery/fulfilment/payment costs and disjoint staff/other overheads. Traffic also needs a compatible session/eligible-order baseline; paid spend must be separated from all marketing. The current source cannot provide those disjoint fields merely by renaming its net revenue per order. No zero split, sample value, new owner assumption, changed baseline or new financial rule was introduced.

The retained `future-plan.ts` engine exposes scenario net turnover (including shipping and later refunds) and EBITDA, not separate scenario net product sales and CM3. Available KPIs are labelled honestly; the unavailable fields are explained rather than relabelled. A future source/model adapter needs separate review. This is a data/contract prerequisite, not permission to add backend work today.

## Requirement matrix

| Requirement | Delivered / explicit limit |
| --- | --- |
| One workspace | `/plan` displays numbered Review priorities → Model a change → Review accepted actions. No Plan/My Actions or Opportunities/Planner/Actions top tabs. Wide priority/model columns; stacked narrow layout. |
| Supported priorities | Up to three local checks use the exact accepted baseline: uncovered paid first-order cost, uncovered overheads, recorded product/variable-cost exposure. Actual shortfalls first, then recorded exposure. No fictional opportunity values, arbitrary confidence, claimed deterioration or summed savings. A recorded cost is not labelled excessive. Missing baseline yields no ranking and explicitly is not an all-clear. |
| Scope transfer | Local Model this retains the selected finding and all three exact baseline version/revision bindings. Workspace identity includes user and full bindings, clearing selection/inputs on source, period, store or user change. External source links accurately say latest constituent month and carry its exact month/version; the local evidence panel shows all three. No external recommendation service or unverified URL assumptions are ingested. |
| Conditional model | Original `projectFuture`, `futureDefaults`, `futureBridge` and historical baseline arithmetic unchanged. Inputs start with zero selected changes, no sample lever values or profit target. Only selected changes drive the model; unavailable repeat-order pool is always zero. Shared timing, spend, trend, costs and incremental margin remain common. |
| Original three methods | All three choices visible in a collapsed coverage panel. Each refuses calculation with a specific useful reason. No stale method result or mixed method input. These methods are deferred, not falsely declared implemented/connected. |
| Results / bridge | Compact unchanged-versus-assumed net turnover and EBITDA plus conditional difference; full model dates. Existing accessible EBITDA bridge with exact values and its denominator step under Per order. Per-order difference is scenario EBITDA/its orders minus unchanged EBITDA/its orders. Net product sales/CM3 remain unavailable as above. |
| Friendly narrative | Plain-language conditional summary, actual source and future dates, assumptions next to results. No forecast, affordability, permission-to-spend or realised-benefit claim. Cash/stock/payout/debtors link only to cash evidence, never enter the P&L model. |
| Progressive detail | Timing/response/costs, source assumptions and original method coverage collapsed. Explore the Numbers visible in header and exact-source panel remains accessible even without baseline. |
| Accepted actions | Shared acceptance/history/review service visibly unavailable. No fake Save/Accept/persistent-action button. Browser records are separately labelled existing read-only drafts, not accepted shared actions. No new save, edit, accept or delete is offered in this UI-only package. |
| Draft preservation | Reads existing `monthly-v2:…:reviewed`, earlier monthly sample and v1 sample keys with existing validators. Full frozen assumptions, owner, dates, stop/success conditions and review history remain readable. Reviewed-company mismatch or malformed storage is withheld without changing bytes. Current scope remounts on signed-in user/store changes; frozen drafts never silently become today's model. |
| Access / stale / missing | Existing authenticated reviewed baseline reader and Pro feature gate retained. Pending/failed sources unmount the ready model, withholding old results. Original missing/zero/negative assumptions return unavailable; no fixture fallback. |

## Checks

`node --experimental-strip-types --test artifacts/virtual-cfo/tests/plan-workspace.test.mjs artifacts/virtual-cfo/tests/future-plan.test.mjs artifacts/virtual-cfo/src/lib/planning/reviewed-plan-baseline.test.ts artifacts/virtual-cfo/src/lib/planning/plan-baseline-evidence.test.ts` — 33/33 passed (9 new workspace groups, 24 existing model/baseline/evidence groups). New tests cover method refusal, local scope links, priority ranking, shared/selected input isolation, unchanged engine/bridge reconciliation, zero/negative/missing inputs and user/store/date/version identities. Existing tests preserve draft round trips and malformed/source-scope rejection.

Full required workspace typecheck/build passed once after stable code with the committed lockfile and matching local dependencies. Existing Vite size/dynamic-import warnings remain. No dependency or TypeScript configuration changes. Independent rendered acceptance is separate and pending at freeze; tests/build do not establish merchant source freshness or hosted acceptance.

## Files and merge

Only Plan-owned files: active `pages/plan.tsx` mount, new `plan-workspace.tsx`, page-local `plan-workspace.css`, `planning/workspace-priorities.ts`, focused test and this handoff. No App, shared controls, original calculations, Profit, Growth, Cash, Settings, API or bootstrap file changed. Original Plan visual/source modules remain available in source for history and engine/draft reuse; the new active page does not mount their old top-level tabs.
