# Fast prepared reporting across all five pages

Owner agreed on 29 November: prepare expensive historical results before pages open, store them in Supabase and read them quickly. Apply the same principle to Scout, Profit, Growth & Marketing, Cash and Plan. Keep simple ratios and interactive scenarios dynamic. This is calculated, versioned data, not manually hardcoded answers.

## Current finding

Financial reads reconstruct raw historical orders, refunds and costs each time. Monthly seals contain authority/manifests rather than ready financial totals. Cash and customer summaries are already stored but repeatedly validate the underlying financial history. One shared financial result is preferable to five page-specific caches.

The accepted Plan release 8e7b2b1 is live. Observed Plan readiness was approximately 23–35 seconds; its three server batch responses were 13.499–15.478 seconds. Figures matched the canonical results, but this does not complete the fast-loading goal.

## Current implementation checkpoint

The shared fast reader, range/cash witness, deterministic CFO comparison preparation and atomic complete-set refresh are now connected in local source. `NIGHT_SCOUT_PREPARED_REPORTING_ENABLED` defaults off. Existing page routes and financial contracts stay the same; no page design or formula changes. A prepared miss is withheld rather than falling back to a slow reconstruction.

Independent actual two-year checks cover all 24 monthly responses, weekly/custom/multi-month responses, dated cash, both Plan baselines and CFO comparison equality. They also cover source appends, approved corrections, membership denial, stale versions and older dependency withdrawal. Local prepared range samples used four to six SQL calls and took approximately 7–21 milliseconds in the disposable database; these are not staging timings.

The real PostgreSQL 17.12 two-session rehearsal covers source-first/publication-first commit and rollback orderings and scoped writer refusal. Its temporary local cluster was stopped and removed. It does not certify the deployed daily writer's permissions or private admission binding.

Verification on this candidate: the complete synthetic domain suite passes all 238 checks; 15 reporting API/startup checks pass; current compact-control browser regressions pass 23 scenarios. An additional actual prepared-service browser test checks twenty fresh monthly loads across five pages, the shared week and reload. Its local warm headline medians were approximately 203–282 milliseconds and all reporting requests settled before the next sample. These use loopback/intercepted transport and a disposable database, not the hosted network, authentication or service. Workspace typechecks and all three builds pass. Six native concurrency checks also passed independently.

## Prepared local components

- A pure prepared-month compiler using existing canonical monthly and daily results, with exact source, formula, allocation and company bindings. Briefing wording is regenerated later rather than frozen.
- A proposed private calculated-results table and source-change counter, with database guards. Relevant history and supplemental inserts, corrections and withdrawals invalidate older prepared results in the same transaction. One change per company per statement avoids per-row overhead.
- Offline tests of exact facts, daily conservation, leap-month edges, malformed/stale records, source changes, replay, rollback, publication fencing, immutability, member access and real existing schema installation. Generated January data also passes compiler-to-SQL storage roundtrip.

The reader is wired into the server only behind its default-off switch. No live database or website uses the new path; no source publication, database installation, access change, provider/feed action, deployment or spending is included.

## Next focused implementation

1. Finish independent all-five-page browser readiness checks and the complete local domain/build gates. Preserve the passed full-history, range, cash, Plan and CFO equality; do not substitute fixture delays for hosted timings.
2. Reconcile the existing daily feed's exact pinned admission contract before live installation. Its catalogue checks include trigger definitions and deny unexpected history-table privileges. Installing generation triggers or granting writer access alone would make that existing feed refuse its preflight. Prepare and independently test the exact amendment and private-binding update together.
3. Verify restricted writer privileges and integrate the atomic complete-set refresh into the reviewed daily publication path. The generic refresh library and disposable-role proof are not the deployed feed integration. Daily financial rows alone do not establish cash or unsupported customer measures.
4. Independent testers compare all five pages with canonical amounts and measure first/warm API and visible readiness separately from background charts. Proposed target: warm selected figures within a few seconds (median 3 seconds, maximum 5 in a small controlled sample), subject to measurement rather than an SLA.
5. Present one exact reviewed staging package covering schema, prepared data, minimum writer/reporting permissions, refresh/feed integration, website release and rollback. Nothing is installed before that approval. No provider/AI/design expansion or paid capacity increase belongs to this batch.

## Essential safeguards

A stored digest, timestamp, version or short cache lifetime alone is insufficient. New source inserts can change a month without changing its existing seal. Source changes must make prior results ineligible immediately. Preparation must publish only if its source counter is still current. Readers freshly check membership and current authority. Missing results remain explicitly missing; no invented zero, substituted month or example values.

Source generations are conservative for the synthetic company: a relevant change invalidates the company's prepared set. Future provider-backed data needs its own covered source-change boundary before using this fast path. Public store metadata writes are not intercepted; readers must compare current currency/timezone directly so unrelated stores are unaffected.

The approved deterministic CFO engine runs during preparation; its compact factual proof and comparison outputs are bound to exact source and rule versions, then freshly authorised at read time. No model calls or new advice logic are introduced. A future calculation or policy revision requires an explicit new preparation generation and republication; unchanged source counters do not make an older rule version valid.


## Completed isolated feed preparation and live release gate

The exact isolated feed candidate 3ea6a2a951cf1ecd30723cccf9b2e1a2c3150db0 passes 41 independent checks including nine actual native integration cases. Its atomic installer preserves financial source fingerprints and existing financial functions, rolls back late failures, and installs only the scoped derived-report preparation capability. The separate initial purpose pins source generation/through-day, refuses repeat publication and never calls financial append. Ordinary refresh follows a confirmed append/unchanged receipt, without retry. No new service or login is proposed; normal existing-service usage increases.

Read-only staging checks found the pre-existing daily feed stopped before writes after its accepted 26 November horizon. Full activation is deferred until diagnosis and baseline reconciliation. The approved multiline diagnostic could not be delivered through Render's single-line field, so its unsaved edit was cancelled; no remote diagnostic or deployment occurred. Keep operational connection/binding details in private evidence, not repository product guidance. Existing website and original feed settings remain unchanged.
