# Growth & Marketing — two-tab page rewrite

Local source preparation on the last verified website baseline `1c3ab60cb03e481b0f784adc8c44eb5a951cf35d`. This implements the owner-approved design-only `629d7293bc9031abc39d0928937b40c6cc560c8f`, v19 Growth & Marketing, including both final images and written handoff. It does not activate or change any provider, database, schedule, access rule, CFO flag or hosted service.

## Requirement matrix

| Requirement | Implementation / evidence |
| --- | --- |
| Active area, two tabs | `/new-marketing`; Marketing Performance and Conversion & Basket. Roving keyboard tabs with arrows/Home/End and labelled tab panels. No fictional-design or Retention tab. |
| Compatibility | `/growth-quality` uses Conversion & Basket by default; `/marketing-efficiency` and `/marketing-efficiency-original` use Marketing Performance. Explicit acquisition/performance/conversion/basket wins; old retention resolves to basket. Tab selection replaces only `tab`, retaining all other query parameters, pathname and hash. Shared period/store/version preferences use existing reviewed-history readers. |
| Acquisition only | Paid first customers, same-population first-order costs/spend, CAC per matched paid first customer and POAS. Platform ROAS is explicitly unavailable; whole-business blended returns are separately scoped in support. |
| Acquisition bridge | Current before-ad pool minus matched spend equals after-ad pool; prior beneath. Volume-at-prior-economics, contribution-per-customer and CAC movements reconcile. Missing first-order costs never borrow whole-business contribution. |
| Conversion populations | Sessions, basket, checkout and purchasing sessions remain distinct from original financial orders. Stage-specific rates, shaded illustrative stage blocks and readable figures; no inferred sessions. |
| Financial flow | Net product sales − COGS = gross profit; gross profit − (variable costs − net shipping) = contribution before marketing. A negative net cost is valid. Marketing excluded. AOV remains original after-discount/pre-later-refund product sales divided by original orders, so it need not multiply to net product sales. |
| Current first / comparison below | Each primary metric and financial stage shows current value above independently checked prior value. Both actual ranges remain visible. Unequal periods carry explicit notice. Missing/loading/failed/cross-company/overlapping prior evidence is withheld. |
| Total / Per order | Shared control. Financial flows divide by each period's own original orders. Acquisition pool flows divide by matched paid first customers in this mode, explicitly labelled; CAC/AOV/counts/rates retain original denominators. Supporting bridge decomposition and conditional estimates are explicitly totals. |
| Visual/support structure | White primary comparison panels, navy native disclosures initially collapsed. Support content mounts on expansion. Acquisition diagnostics stay off Conversion; funnel/order economics stay off Marketing Performance. |
| Supporting views | Acquisition first-order economics, media-efficiency definitions and reviewed CAC trend; Conversion funnel table, reviewed orders buckets/history, AOV history, unavailable item/basket evidence and per-order economics. Exact source evidence remains reachable from header in every state. |
| Friendly next checks | Deterministic paragraphs describe checked amounts or explain missing inputs. Conditional £1 acquisition levers state fixed volume/other-factor assumptions and before-overhead status. Conversion does not invent opportunity values without sufficient inputs. No model calls or saved actions. |
| Missing / stale / access | Existing `useReviewedHistory`, `useReviewedSupplement`, `useObservedSupplement` gates retained. A page-level check additionally hides current financial values while fetching/failed and requires same-store/currency/timezone/non-overlapping prior scope. No fixture imports in the active page/model. |

## Quantity and source audit

The existing Shopify query in `experiments/shopify/queries.mjs` requests original line-item and refund-line quantities. `map-sales.mjs` checks positive safe-integer original quantities and non-gift-card lines, but this does not establish a reviewed reporting unit population. The existing monthly composition exposes monetary totals plus `originalOrders`/`originalProductSales`; `reporting-range/composition.ts` validates and sums `grossProductSales`, `discounts`, `netProductSales`, `netShipping` and `originalOrders`, with no unit aggregate. `history-reporting.ts` does not provide a separate verified item-count field. Accordingly this UI has no units/items-per-order/sales-per-item calculation. No persistence or ingress change was attempted. A complete item eligibility/refund/return/gift-card/unit reconciliation remains separate work.

All displayed connected supplemental activity is labelled reviewed synthetic evidence, not merchant Shopify measurements or platform attribution. Observed open-period activity does not assert financial costs or first-order economics. Missing merchant session events, platform-attributed sales and verified item quantities remain dashes with reasons.

## Validation and limitations

- Focused command: `node --experimental-strip-types --test artifacts/virtual-cfo/tests/growth-two-tabs.test.mjs artifacts/virtual-cfo/tests/marketing-decision-rules.test.mjs` — 25/25 passed (11 new, 14 existing).
- Frontend TypeScript check passed before final tests.
- Required complete workspace build passed once after stable source, using the committed lockfile and existing matching dependencies. Existing Vite bundle-size/dynamic-import warnings remain; no dependency/config relaxation.
- Independent rendered browser acceptance is a separate gate; author arithmetic and build checks do not establish live source freshness, merchant attribution, or hosted acceptance.

Old browser scripts tied to the superseded three-tab/fictional-design UI are historical, not the new requirements. The new focused tests verify real-format reviewed source arithmetic, denominator separation, missing/zero states, compatibility, and stale/date/store comparison refusal. No live calls, source publication or deployment occurred.
