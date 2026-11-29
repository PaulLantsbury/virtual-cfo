# Reporting loading critical path — 29 November 2026

## Scope

Prepared source improvements on top of the working weekly Cash release. No page redesign, financial-rule change, database schema/write/access change, provider/feed action, AI activation or extra infrastructure/spending. The current staging website stays unchanged until a new exact release is approved.

## Measured causes and changes

### Repeated database transport for available months

The two-year catalogue made 127 database round trips. The prepared reader preloads the same monthly coverage, seals, selected heads, prior selections and invalidations inside the already member-authorised read-only repeatable-read transaction. Original per-month validators still decide what may be listed; correction ancestry and approval proofs still use their original queries. Nothing is cached across requests.

The real two-year disposable database produced an identical response with 11 round trips. Network-free local listing time was 17 ms before and 5 ms after; that timing is not a hosted claim. Separate monthly financial reconstruction remains unchanged (16 round trips in the measured case). No new grant is required: the existing reader already selects these fields.

Observed old staging response times from a recent subset: available-months median3,175ms (5samples), individual financial median2,699ms (68samples), range median7,634ms (5samples). These are observational server timings, not a paired benchmark or service guarantee. Private query parameters and account details are excluded.

### Availability refresh cancelling useful work

Previously, a same-key availability refresh temporarily erased the internal scheduling snapshot, changed selected-report query keys, cancelled the pending read and then started it again. The prepared hook keeps the matching scheduling snapshot while refreshing, but still withholds every displayed financial result until authority is freshly checked. New versions, withdrawn/failed authority and user/store changes remain refusal/rebinding events. Focus refresh, staleTime and server membership checks are not relaxed.

A replay of the actual hook with real TanStack query observers reduced two detail reads/one cancellation to one detail read/no cancellation. This is a measured local lifecycle proof, not a user-perceived hosted timing.

### Important figures waiting behind charts

The shared in-flight queue now chooses current/selected figures and Plan's three-month starting inputs before queued background chart history. Joining a queued background request promotes the same request rather than duplicating it. Active work is not interrupted, the two-active core-reporting-read bound is unchanged, each subscriber receives its own response copy and completed responses are never retained as a result cache. Optional status endpoints outside that queue can overlap; the two-read bound is not a promise about all HTTP traffic or already abandoned server work.

## Verification and limits

Verification passed: 53 client checks, 12 API checks, 12 backend correction/availability/access checks and 19 independent browser scenarios. An additional independent eight-case SQL sweep includes real two-year Cash/journal reconciliation and restricted access (some correction cases overlap the backend sweep). All workspace typechecks and all three builds pass. Existing locked dependencies were used directly because the newer local package runner refuses pre-existing shared dependency links; nothing was reinstalled or changed to bypass a product check.

The independent controlled twelve-month browser case used100ms fictional response delays. These single-trial visible-headline observations measure scheduling only; they do not include the backend batching gain and are not hosted claims:

| Page | Before (ms) | Candidate (ms) |
| --- | ---: | ---: |
| Scout cold reload | 407 | 435 |
| Profit navigation | 255 | 184 |
| Growth navigation | 489 | 393 |
| Cash navigation | 1,005 | 421 |
| Plan navigation | 1,224 | 974 |

Cold Scout showed no improvement in this controlled case. Background history completion is a separate measure. Both old and candidate traces retain the same expected figures/unsupported states. The candidate's raw simulated-handler overlap peaked at three because the separate default-off Xero cash-readiness status request can overlap two core reporting reads; this is not a demonstrated queue-limit breach and was not hidden by altering provider-status behavior.

Final independent evidence and exact source are recorded in the roadmap and private release approval. Checks cover two-year financial/Cash equivalence, corrections/invalidation/member refusal, duplicate/corrupt authority, refresh with old figures withheld, new version rebinding, withdrawal/failure/store change, all five pages and shared reporting controls. API and build/type checks remain required.

Controlled browser timing uses explicit visible main figures and later visible-history completion separately, with fictional delays. It must not be labelled hosted performance or used to promise a percentage speedup. The initial selected-report validation and detailed financial reconstruction still have their existing cost. Do not replace validation with broad caching, bulk-prefetch all pages or raise concurrency/compute without a separately reviewed reason.

## Hosted release acceptance

After exact owner approval, deploy only the tested website/API revision to existing staging. Confirm the actual client and health, then measure server endpoint timing and visible figures separately for the same company and period across Scout, Profit, Growth, Cash and Plan. Recheck weekly28September–4October2026, whole/multi-month and Custom figures; preserve honest dashes for unsupported fields. Verify refresh/version/store safety and keep source completeness checks. Retain or restore the confirmed working release if correctness or acceptance fails, and record actual latency rather than assuming local gains transfer to staging.

Current rule-based CFO wording remains default; the guarded ChatGPT wording milestone follows reliable calculation/performance acceptance. Provider work remains separately gated.
