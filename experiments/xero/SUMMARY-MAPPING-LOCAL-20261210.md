# Connected summary mapping: local review package, 10 December 2026

Accepted compact interface baseline: 08cf7da04b1bc03a4f4069ea3a1047b488a1136f. The dedicated `xero-mapping-preview.html` now composes that editor with an injected mapping port and a fictional, disposable service model. App, the working saved-mapping reader, deployed routes, SQL and provider connections are unchanged. No network transport, credentials or hosted persistence is introduced.

## Existing contracts and explicit adapter

The nine-leaf `SummaryPnlMapping` validator remains authoritative. The existing five-category mapping API cannot represent all nine leaves, so no lossy reverse conversion is used. The existing in-memory service implementation is extracted into a browser-safe core; its original exported Node factory retains the same SHA-256 legacy snapshot calculation and default five-category behavior. Summary mode explicitly injects `summaryMappingAdapter` and uses the same version/audit/history store and membership/connection enforcement. No separate replacement store is created.

The editor port has three asynchronous operations:

- `directory({storeId, connectionId})`: authorized directory with server-derived tenant, immutable account IDs, optional authoritative display code, name/type/status, exact revision, and latest lineage version ID.
- `history({storeId, connectionId})`: same-scope immutable summary versions in chronological order; includes future-effective versions so new confirmation cannot silently supersede a scheduled change.
- `confirm({storeId, connectionId, effectiveFrom, mapping: {summary, directoryRevision, previousVersionId}})`: the existing strict router command envelope with an explicit summary-mode mapping payload. Actor, role and tenant never appear in the browser command. The trusted service checks membership/owner, connection/store/tenant binding, exact reviewed directory and previous version, all active supported P&L accounts, account activity/type, uniqueness and a strictly later effective date before append.

The local fixture's identity is intentionally fictional, not an authentication implementation. Browser role state is never used as proof of ownership. A real transport must authenticate every operation using the existing server boundary. It must not mount the disposable model in production. Directory/history routes, durable summary persistence and atomic concurrent version checks are hosted composition dependencies; this package does not claim those are installed or implemented. Directory code is optional metadata and never substitutes for account ID; current legacy snapshots retain their previous exact shape. The summary snapshot includes code when supplied. Missing account totals do not become zero-valued previews.

## Review behavior

Compact code/name tiles and category dropareas remain. Multiple account IDs can map to one category; moving an account overwrites its sole destination. Bank and archived accounts stay excluded; supported Xero P&L types include REVENUE/SALES and DIRECTCOSTS/EXPENSE/OVERHEADS/DEPRECIATN. Type compatibility is broad; economic classification still needs owner judgment. Every supported active P&L account must be included once; every category needs accounts or explicit not-applicable.

A validated latest saved summary initializes the editor. Existing mappings can be inspected in collapsed history, including assignments and effective dates; confirmation appends rather than overwrites. Initial effective date is retained, forcing deliberate later-date selection before a replacement succeeds. Legacy five-category input is rejected by this initializer rather than silently promoted. Local drafts are bound to store, connection, tenant, exact directory revision and lineage head. Invalid dates, stale/inactive/missing/wrong-type accounts, stale directory or prior-version pins, foreign scope and forged identity fields fail closed. Uncertain confirmation leaves editing unavailable; there is no automatic retry.

Controller generation fencing prevents delayed directory/history/confirmation responses from populating a different selected store. The React wrapper also masks a previous scope before the effect runs. The fixture lives only in the dedicated preview entry; no provider call or browser import of Node crypto is required. The preview's confirmed examples disappear when reloaded because its backend is disposable. The visible fictional disclaimer remains.

## Validation and release boundaries

Required complete Xero domain and full workspace build/typechecks are recorded in the sibling private package `work/provider-mapping-20261210`. Focused new tests cover many-to-one/no duplicate counting, immutable prior history and as-of selection, missing/inactive/type checks, nonowner/foreign-store/foreign-connection rejection, exact directory/prior-version conflicts, invalid dates, stable IDs with identical codes, scoped browser drafts, delayed load and confirmation responses, uncertain outcomes and rejected legacy initialization. A separate preview production bundle verifies the otherwise-unmounted entry has no Node-only bundling dependency. Browser interaction/visual acceptance is independently reviewed, not inferred from domain or build checks.

Source publication, hosted composition/persistence installation, UI activation and real Xero journeys remain separate owner decisions. No current approval for any live action is implied by this local candidate. No live feed, financial reader, provider app, credentials, SQL, accounts, codes, transactions or spending changed.
