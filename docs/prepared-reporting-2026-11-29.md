# Fast prepared reporting across all five pages

Owner agreed on 29 November: prepare expensive historical results before pages open, store them in Supabase and read them quickly. Apply the same principle to Scout, Profit, Growth & Marketing, Cash and Plan. Keep simple ratios and interactive scenarios dynamic. This is calculated, versioned data, not manually hardcoded answers.

## Current finding

Financial reads reconstruct raw historical orders, refunds and costs each time. Monthly seals contain authority/manifests rather than ready financial totals. Cash and customer summaries are already stored but repeatedly validate the underlying financial history. One shared financial result is preferable to five page-specific caches.

The accepted Plan release 8e7b2b1 is live. Observed Plan readiness was approximately 23–35 seconds; its three server batch responses were 13.499–15.478 seconds. Figures matched the canonical results, but this does not complete the fast-loading goal.

## Prepared locally in this first batch

- A pure prepared-month compiler using existing canonical monthly and daily results, with exact source, formula, allocation and company bindings. Briefing wording is regenerated later rather than frozen.
- A proposed private calculated-results table and source-change counter, with database guards. Relevant history and supplemental inserts, corrections and withdrawals invalidate older prepared results in the same transaction. One change per company per statement avoids per-row overhead.
- Offline tests of exact facts, daily conservation, leap-month edges, malformed/stale records, source changes, replay, rollback, publication fencing, immutability, member access and real existing schema installation. Generated January data also passes compiler-to-SQL storage roundtrip.

These are isolated experimental files. No application reader or live database uses them; no source publication, database installation, access change, provider/feed action, deployment or spending is included.

## Next focused implementation

1. Add the member-authorised fast reader behind existing response contracts, using the current server-side source counter, exact versions and live currency/timezone checks. No expensive raw-history reconstruction on a prepared hit. No hidden slow fallback on a prepared miss.
2. Prove the full real two-year history, weekly/custom/multi-month sums, customer dependencies and dated cash reconciliation. Daily financial rows alone do not establish cash or unsupported customer measures. Keep actual dated cash distinct from allocated profit costs.
3. Add atomic complete-set publication and refresh using the existing writer, including a genuine two-connection race test. Restricted writer privileges and existing daily-feed compatibility remain required work; installing the proposed guards alone would block writes without that capability.
4. Independent testers compare all five pages with canonical amounts and measure first/warm API and visible readiness separately from background charts. Proposed target: warm selected figures within a few seconds (median 3 seconds, maximum 5 in a small controlled sample), subject to measurement rather than an SLA.
5. Present one exact reviewed staging package covering schema, prepared data, minimum writer/reporting permissions, refresh/feed integration, website release and rollback. Nothing is installed before that approval. No provider/AI/design expansion or paid capacity increase belongs to this batch.

## Essential safeguards

A stored digest, timestamp, version or short cache lifetime alone is insufficient. New source inserts can change a month without changing its existing seal. Source changes must make prior results ineligible immediately. Preparation must publish only if its source counter is still current. Readers freshly check membership and current authority. Missing results remain explicitly missing; no invented zero, substituted month or example values.

Source generations are conservative for the synthetic company: a relevant change invalidates the company's prepared set. Future provider-backed data needs its own covered source-change boundary before using this fast path. Public store metadata writes are not intercepted; readers must compare current currency/timezone directly so unrelated stores are unaffected.
