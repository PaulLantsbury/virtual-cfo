# Observed synthetic cash and customer extension

Prepared locally on 30 November. **Not published, installed, loaded or enabled.**

## Scope and why a separate contract is needed

The released supplemental history contains 24 complete cash months and 24 complete acquisition months, ending October 2026. The financial source has completed activity through 29 November, but November has not closed and its payroll/month-end costs are not complete. The existing monthly summary table and reader deliberately require a complete calendar month and a selected financial seal. Do not manufacture a November seal, insert a partial month into that table, or report partial costs as full-month profit.

The separate `synthetic-daily-observed-supplement-v1` proposal covers **1–29 November only**, bound to the exact current synthetic store, edition, financial generation and source horizon. It makes known, completed-day observations usable without weakening the closed-month contract. The existing monthly snapshots, financial journals, prepared financial results and page designs remain unchanged.

The proposed initial publication is finite. It is **not an ongoing cash/customer daily feed**, and it does not silently expand the financial programme's 19 December limit. Initial publication still requires the exact reviewed generation and horizon. A later successful financial append may preserve access to the already accepted prefix only when its whole anchored event count, immutable source protections, October opening-cash hash and absence of corrections/invalidations remain checked. This does not add observations after 29 November. Any changed accepted prefix must withhold the package.

## What it can establish

- Bank cash at a selected covered date, opening and closing bank balances, actual dated operating cash movements and unsettled provider funds. Full journal history is reconstructed from the original November 2024 capital entry; November 2026 does not restart bank cash.
- Identified first and repeat orders, guest and unknown order counts, paid-first customer count, deduplicated identified active/returning customers, and dated net product revenue after refund events.
- Exactly reconciled advertising partitions: paid-first acquisition, other/retention and unallocated. Ratios can use the matching selected-period numerators and denominators; counts of organic/email, guest and unknown orders never become paid first customers.
- Declared synthetic session, cart, checkout, purchasing-session and order observations. They are a simulated source, not Google/Meta attribution or genuine merchant web analytics.

Cash balances are endpoint stocks. Cash flow is the sum of actual dated bank movements. Neither is divided by orders or spread across weeks. Bank capital is not sales. Refunds affect the day on which the refund is recorded, including refunds for earlier orders. Identified customer counts are deduplicated over the full requested range, rather than summed from daily distinct counts.

## What it cannot establish

This contract explicitly does not assert financial cost completeness, first-order contribution, mature cohort economics, EBITDA-to-cash reconciliation for an unclosed month, bank-cash payback, cash available to spend or permission to increase advertising. Those measures must retain their existing supported source or a dash. In particular, a full observed advertising/customer denominator does not turn incomplete profit costs into complete profit.

## Small storage and fast read

One private immutable snapshot contains a bounded batch of daily observations. Its exact whole-body hash is pinned independently by the reviewed source manifest; successful structural validation or a caller-supplied rehash is insufficient authority. No browser/default role or daily feed role receives access. The existing reporting server receives only separately reviewed membership-limited SELECT. The API must return aggregate counts/amounts and omit private synthetic identity witnesses.

A single member-scoped repeatable-read transaction checks the current source generation/horizon and exact accepted body hash before producing the requested range. It does not regenerate two years of data or issue a separate database call for every day. Existing high-speed reporting targets and figures must be independently rechecked after any separately approved hosted release.

## Initial publication and independent checks

The SQL producer prepares a single bounded transaction, not an executor. It checks the real expiry/day, exact unchanged generation/horizon, original anchored source identity, the existing October closing-cash snapshot, every reviewed November source event ID/hash/date, the independently reviewed whole anchored prefix count, absence of any company correction or invalidation, and an empty or byte-equivalent existing publication. It inserts only the new private sidecar and verifies its exact body. It performs no financial/source write, provider call, daily append, permission grant or scheduling action. Conflict or drift aborts the transaction; it is not permission to regenerate and retry automatically.

Fifteen focused checks pass: journal-referenced amounts, negative cash-flow dates, customer and advertising denominators, distinct customers across days, date/source/generation refusal, older-date prefix insertion and invalidation refusal, SQL-delimiter refusal, structural/no-profit limits, actual PostgreSQL publication/replay/conflict rollback, actual RLS member/nonmember isolation, browser/feed denial and immutability. Independent testers additionally use their own raw-journal calculation and adversarial cases. These local checks are not live acceptance.

## Follow-up before calling latest-period coverage continuous

Prepare a separately bounded derived refresh after each successful financial append, with an exact limited writer capability, atomic body publication and independent admission/correction checks. Test month-end rollover and failure recovery without financial append replay. A first closed-November monthly extension should use the actual November financial seal after month end and separately reviewed cash/acquisition inputs. Neither November's final day nor a mature cohort may be invented today. Preserve supported historical monthly summaries when a newer open-period refresh fails.

The initial release package must state its exact source, SQL hashes, fixed date coverage, deadline, private read access, website changes, rollback/stop conditions and the fact that ongoing daily refresh is excluded. Obtain approval for that concrete package before any live action.
