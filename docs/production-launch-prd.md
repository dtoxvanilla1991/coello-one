# Coello One: Production Launch PRD

**Status:** Draft roadmap; not launch approval or a completed security, legal,
or infrastructure audit.

**Companion:** [System design PRD](./system-design-prd.md). This document turns
its target requirements into a dependency-ordered delivery plan. Confirmed
decisions below are product intent, not claims about existing behavior.

## Outcome and scope

Enable a customer to find an available product, review and pay for exactly the
selected items, and receive dependable delivery and support. Operators must be
able to account for every payment and unit of stock, recover failures, and
safely pause sales. Browse, bag, checkout, inventory, fulfillment, support,
security, accessibility, localization, and operations are in scope. Accounts,
new markets, AI coaching, wearables, AR, and additional payment methods require
separate decisions; guest checkout is the working assumption.

**Live-payment status: NO-GO.** Checkout currently charges a fixed item rather
than the bag and does not reserve stock. Do not enable live checkout until all
applicable gates below have evidence and owner sign-off. This is a launch
instruction, not a claim that an existing technical switch enforces it.

> **Cannot-miss launch blocker — scheduled recovery:** select a scheduler and
> hosting platform; deploy, secure, monitor, and test the reservation-recovery
> worker, including missed runs and provider outages. A worker implementation
> without an operating schedule is insufficient. No live checkout before this
> is complete and verified.

## Confirmed decisions and unresolved boundaries

| Topic             | Decision / status                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Markets           | UK and EU are intended launch markets. Approve an explicit country and territory allowlist and any phased exclusions before selling.                                                                                                                                                                                                                                                          |
| Delivery          | £5 flat delivery per order is the intended policy. Apply the same rule to the bag and checkout; remove conflicting free-delivery claims. Confirm carrier coverage, delivery promises and the treatment of tax, duties and exceptions before launch.                                                                                                                                           |
| Prices            | Displayed product prices include tax. The tax treatment, destination rules, registrations, currencies and any import charges still require professional review; do not infer them from the display policy.                                                                                                                                                                                    |
| Payment           | Cards initially, using Stripe. Use test mode only during development.                                                                                                                                                                                                                                                                                                                         |
| Inventory         | MySQL is the intended authoritative inventory store, keyed by product, fit, color and size; the existing Flask/SQLite store is not the selected checkout authority.                                                                                                                                                                                                                           |
| Development stock | **Test data only:** 3,000 garments split equally by men/women and S/M/L across three colors, plus 295 resistance-band kits. For each of the six fit/size groups, distribute 500 as 166/167/167, rotating the 166 so each color totals 1,000. Validate actual variants against the catalog. Never seed these quantities into production; actual stock must be counted and approved separately. |
| Recovery          | A recovery worker is intended; scheduler and host are undecided. Live checkout remains blocked until its scheduled operation is proven.                                                                                                                                                                                                                                                       |

Business owner approval is required for launch countries, tax and customs
handling, actual counts, fulfillment, returns, hosting, support ownership,
budgets, and the proposed targets below. A language is not a shipping country.

## Current-state evidence and limits

This is a focused repository review, not a production-environment inspection.
Deployment configuration, provider account settings, legal compliance, real
stock, production telemetry and actual service levels remain unverified.

| Area             | Evidence and consequence                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and bag | [Session creation](../coello-one/app/api/checkout/session/route.ts) uses a fixed line item and £5 shipping; [bag state](../coello-one/app/store/cartStore.ts) uses different shipping rules. Neither currently proves that the selected bag is charged.                                                                                                                    |
| Stock            | [Flask stock](../flask-server/app.py) uses a separate SQLite store without checkout integration; its product/size model does not cover the chosen fit/color/size identity.                                                                                                                                                                                                 |
| Orders           | The [webhook](../coello-one/app/api/stripe/webhook/route.ts) verifies signatures and [persists events and snapshots](../coello-one/app/api/stripe/webhook/persistStripeEvent.ts), but duplicate, concurrent and out-of-order effects and inventory reconciliation are not established end to end.                                                                          |
| Catalog          | [Schema](../coello-one/lib/drizzle/schema.ts) contains catalog prices and variants. [Bag recommendations](../coello-one/app/components/bag/constants.ts) include static extras; catalog and inventory support for each must be verified before sale.                                                                                                                       |
| Help             | [Contact](../coello-one/app/%5Blocale%5D/%28infrastructure%29/help/contact-us/ContactForm.tsx) and [returns](../coello-one/app/%5Blocale%5D/%28infrastructure%29/help/return-an-item/ReturnRequestForm.tsx) report success after local validation without sending a request; the latter claims an email and label were sent.                                               |
| Analytics        | The [analytics adapter](../coello-one/app/utils/analyticsAdapter.ts) is a dispatch interface, not evidence of an operational reporting backend or consent management.                                                                                                                                                                                                      |
| CI               | Existing checks cover frontend and Flask quality checks, builds/tests, MySQL connectivity and Snyk. The MySQL smoke is a health query, not checkout integration; Snyk is advisory where configured to continue on error. A required `build-and-test` gate fix exists in a separate local worktree, but is not yet demonstrated on GitHub or enforced by branch protection. |

The [catalog seed](../coello-one/scripts/seed.ts) includes destructive table
truncation. Do not use it against shared or production data.

## Actors, journeys and success criteria

Actors: customer, catalog/inventory operator, fulfillment/support operator,
engineering/on-call, finance/tax adviser and business owner. Roles below are
responsibilities to assign, not named or staffed owners.

1. **Browse and purchase:** Given an available variant, the customer adds a
   quantity, reviews the price and delivery, and pays by test card. The
   provider and durable order match the reviewed bag and the allocated stock.
2. **Compete for stock:** Given one unit, concurrent customers cannot both
   receive a paid, fulfillable order for that unit; any exceptional payment is
   identified and handled, not silently discarded.
3. **Failure and recovery:** Given an abandoned session, duplicate or missed
   event, failed payment, or temporary provider outage, the operator can
   recover without prematurely releasing paid stock or duplicating fulfillment.
4. **Get help:** A customer sees truthful delivery and returns terms and either
   receives a genuinely submitted request confirmation or a clear alternative.
5. **Operate and pause:** The operator can reconcile stock and payments, receive
   actionable alerts, restore data, and stop new sales without preventing
   processing of already-paid orders.

The following are proposed, not measured or approved: every case in the agreed
test matrix charges the reviewed amount; zero oversold units and duplicate
fulfillment in concurrency/replay tests; all critical journeys pass keyboard,
screen-reader and mobile checks in both locales; and at least 90% of a small
usability-study sample reaches reviewed checkout within three minutes.
Establish baselines, sample sizes, performance budgets and alert thresholds
with the owner before treating them as commitments.

## Delivery plan and acceptance requirements

Each item is an independently verifiable target. **P0** is a launch blocker;
**P1** may be deferred only with owner-approved scope and a documented
workaround. Link evidence and the assigned person in the release record.
Requirements REQ-001 through REQ-011 remain in the companion PRD.

### Phase 0 — Define boundaries and protect customers

- **REQ-012 — P0; owner: business + engineering.** Agree the launch-country
  allowlist, permitted products, shipping policy, pricing currency, tax and
  import-charge responsibilities. Acceptance: an approved decision record
  contains destination examples and reviewed bag/checkout totals; unsupported
  destinations cannot complete checkout.
- **REQ-013 — P0; owner: engineering + support.** Prevent false contact and
  returns confirmations: implement a real, monitored submission workflow or
  remove the submission/claims and provide an actionable support route.
  Acceptance: success appears only after confirmed delivery to the selected
  support system; failure is visible and recoverable, in both locales.
- **REQ-014 — P0; owner: business + legal/tax advisers.** Approve applicable
  consumer, tax, privacy, cookie, delivery and returns terms for each launch
  jurisdiction, including duties and cancellation/refund processes. Acceptance:
  reviewed policies are published and match implemented flows. This is not a
  legal opinion; UK/EU intent does not establish compliance.

### Phase 1 — Catalog and authoritative inventory

Depends on the product/market boundaries in REQ-012.

- **REQ-015 — P0; owner: engineering + inventory operator.** Establish stable
  purchasable product/fit/color/size identities and authoritative server-side
  currency and minor-unit prices. Acceptance: valid catalog variants resolve
  uniquely; unknown, inactive or non-purchasable extras cannot be charged.
- **REQ-016 — P0; owner: engineering + inventory operator.** Implement MySQL
  inventory, movements and reservations with transactional concurrency control.
  Acceptance: available stock never goes negative in concurrent final-unit and
  multi-item tests; an all-or-nothing reservation leaves no partial holds.
- **REQ-017 — P0; owner: inventory operator + engineering.** Provide
  non-destructive, environment-restricted test seeding and an auditable
  adjustment/import process. Acceptance: isolated test counts match the table
  above; production counts are separately counted, approved and reconciled;
  test quantities cannot accidentally overwrite live stock.
- **REQ-018 — P0; owner: engineering.** Connect product availability and bag
  validation to the same authority, including fit and color. Acceptance:
  unavailable and unknown stock states are distinct; a stale bag is rechecked
  before payment and customers can resolve unavailable quantities.

### Phase 2 — Checkout and payment correctness

Depends on REQ-012 and REQ-015–018. Design and test the cross-system lifecycle
before connecting live credentials.

- **REQ-019 — P0; owner: engineering.** Validate variant identifiers and
  bounded integer quantities on the server; derive all item prices, currency
  and £5 delivery from authoritative data. Acceptance: multi-item, tampered,
  invalid, mixed-currency and stale-price cases cannot yield an incorrect
  charge; a changed quote requires customer review before payment.
- **REQ-020 — P0; owner: engineering + finance.** Apply the approved
  destination-specific tax treatment without adding tax twice to inclusive
  prices. Acceptance: reviewed examples for each approved tax scenario match
  item, delivery, tax disclosure and provider totals, including rounding.
- **REQ-021 — P0; owner: engineering.** Create an order/checkout attempt and
  reserve the exact bag before creating a provider session. Define durable
  states and atomic transitions, request idempotency, provider idempotency and
  expiry. Acceptance: retries, concurrent submissions and ambiguous provider
  timeouts cannot create untracked charges, duplicate holds or oversell.
- **REQ-022 — P0; owner: engineering.** Process verified provider events with
  durable, idempotent effects and monotonic order/payment transitions.
  Acceptance: duplicate, concurrent and out-of-order events, persistence failures
  and retries produce one correct allocation and fulfillment decision. Do not
  fulfill solely from a browser redirect.
- **REQ-023 — P0; owner: engineering + operations.** Implement the recovery
  worker and **select, deploy, secure, schedule and monitor it**. Reconcile
  provider state before releasing an uncertain reservation; handle missed
  webhooks, expired sessions, late payments, overlapping runs and provider
  outages without releasing stock known or possibly paid. Acceptance: staged
  fault-injection tests prove recovery and safe retry, a missed schedule alerts
  an identified on-call owner, and an operator has a tested manual procedure.
- **REQ-024 — P0; owner: engineering + support.** Make pending, paid, failed,
  expired and cancelled outcomes truthful and recoverable. Acceptance: a
  customer never sees a success solely because a redirect occurred, and can
  retry safely without generating duplicate purchases or losing held stock.
- **REQ-025 — P0; owner: engineering + security.** Use configured allowlisted
  return origins, authorize order access, protect stock mutations, validate
  inbound requests and minimize stored payment/customer data. Acceptance:
  negative tests reject untrusted origins, unauthorized reads/mutations and
  invalid webhooks; a security review records remaining risks.

### Phase 3 — Storefront, fulfillment and support

Depends on the approved policies and the relevant Phase 1–2 contracts.

- **REQ-026 — P0; owner: design + engineering.** Make the reviewed bag,
  shipping, inclusive prices, checkout and final outcome consistent. Acceptance:
  mobile and desktop browser tests cover add/edit/remove, quantity changes,
  stock loss, payment retry and both locales; no obsolete free-delivery
  promotion remains for the flat-rate policy.
- **REQ-027 — P0; owner: fulfillment + finance.** Define and operate the
  order-to-dispatch workflow, customer confirmation, shipping tracking,
  cancellations, refunds and inventory adjustments. Acceptance: a test order
  is fulfilled once, a refund/cancellation is reconciled, and each handoff has
  an owner and escalation path.
- **REQ-028 — P0; owner: accessibility + design.** Validate critical journeys
  against the agreed accessibility standard, including keyboard, focus,
  screen reader, zoom, contrast, errors and reduced motion. Acceptance:
  representative 320 CSS-pixel/mobile and desktop journeys pass in en-GB and
  es-ES, with unresolved blockers remediated before launch.
- **REQ-029 — P0; owner: product + support.** Verify product details, sizing,
  availability, delivery and returns copy against actual operations in both
  locales. Acceptance: an owner signs off the published copy and all purchase
  options have a verified catalog and fulfillment path.
- **REQ-030 — P1; owner: product + engineering.** Decide whether bag
  persistence across reloads/devices is required. Acceptance: implement and
  test the approved behavior or explicitly document the limitation and its
  customer impact; persistence must not bypass stock/price revalidation.

### Phase 4 — Production operations and evidence

Depends on implemented flows and approved hosting. No production go-live based
only on unit tests or cached builds.

- **REQ-031 — P0; owner: platform + engineering.** Provision separate
  development, staging and production services, restricted credentials,
  webhook endpoints, secret rotation and least-privilege access. Acceptance:
  staging uses isolated data and provider test mode; configuration and access
  are reviewed without exposing credentials in source or logs.
- **REQ-032 — P0; owner: platform + on-call.** Establish monitored database
  backups, retention, restore and recovery objectives. Acceptance: restore an
  isolated copy, verify orders and inventory, record actual restore time and
  agree recovery objectives and incident ownership.
- **REQ-033 — P0; owner: engineering + on-call.** Monitor payment failures,
  event backlog, reservation age, reconciliation discrepancies, worker
  heartbeats, stock errors and service availability. Acceptance: staged faults
  generate actionable alerts to a staffed channel, with runbooks for retries,
  manual reconciliation and escalation; logs omit secrets and unnecessary PII.
- **REQ-034 — P0; owner: engineering + security.** Ship and verify a required
  CI build/test gate and branch protection; run meaningful database-backed
  checkout tests, security scanning and dependency review. Acceptance: a
  deliberately failing required job blocks merging, a passing run allows it,
  and advisory scans are not represented as blocking. Resolve or explicitly
  accept scan findings and investigate missing/neutral security configurations.
- **REQ-035 — P0; owner: privacy + engineering.** Define retention, deletion,
  access and consent for order data, webhook payloads and analytics.
  Acceptance: privacy copy matches actual processing; optional tracking waits
  for required consent, withdrawal works, and an operator can execute data
  requests without destroying records that must be retained.
- **REQ-036 — P0; owner: QA + engineering.** Run end-to-end tests against
  isolated MySQL, the scheduled worker and Stripe test mode, including provider
  webhook delivery, failure injection, concurrency and recovery. Acceptance:
  the agreed matrix passes with persisted order, stock and payment evidence;
  mocked tests alone do not satisfy this requirement.
- **REQ-037 — P0; owner: product + platform.** Establish mobile performance
  budgets, capacity assumptions, deployment, rollback and sale-disable
  procedures. Acceptance: measured staging results meet owner-approved
  budgets; rehearse rollback and disabling new purchases while continuing
  webhook processing and reconciliation for existing orders.

## Release gates and operating cadence

1. **Design gate:** assign accountable people; approve REQ-012, legal/tax
   direction and lifecycle/transaction design. Record unresolved decisions.
2. **Staging gate:** complete REQ-013–030 as applicable; run REQ-036 with
   isolated infrastructure and test-mode payments, including recovery races.
3. **Launch gate:** complete all P0 items, especially scheduled worker
   operation, actual stock sign-off and REQ-031–037; attach evidence, record
   residual risks, and obtain business, engineering, operations and legal/tax
   sign-off. Any unmet P0 is **NO-GO**.
4. **After launch:** named on-call reviews alerts, payment/stock
   reconciliation, fulfillment exceptions and support requests daily at first;
   track conversion and performance only with appropriate consent. Review
   incidents, refunds, customer feedback and risk acceptance regularly; adjust
   cadence and objectives from observed volumes.

## Decision register

| Decision still needed                                                         | Responsible role              | Required before                |
| ----------------------------------------------------------------------------- | ----------------------------- | ------------------------------ |
| Hosting and scheduler, worker cadence, alert thresholds and on-call           | Platform + business           | Live checkout                  |
| Exact launch territories, currency and handling of duties/import charges      | Business + tax/legal          | Checkout policy and release    |
| VAT registrations, tax rates, inclusive treatment and invoices                | Finance + tax adviser         | Tax implementation and release |
| Actual variant counts, stock ownership and adjustment authorization           | Inventory operator + business | Production stock import        |
| Carrier, delivery windows, fulfillment, returns, refunds and support provider | Business + operations         | Policy publication and release |
| Privacy/consent model, retention periods and data-request process             | Privacy/legal + engineering   | Production processing          |
| CI enforcement, scan thresholds, risk owner and exception process             | Engineering + security        | Branch-protection gate         |
| Production credentials, monitoring, recovery objectives and rollback owner    | Platform + business           | Production deployment          |
| Account and bag-persistence policy; usability/performance targets             | Product + design              | Corresponding scope approval   |

## References

- [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment)
  and [Checkout Session creation](https://docs.stripe.com/api/checkout/sessions/create):
  verify current provider behavior during implementation.
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- [UK consumer contracts guidance](https://www.gov.uk/online-and-distance-selling-for-businesses).
- [ICO cookies guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/).

These references inform design; none replaces jurisdiction-specific advice,
an operational review, or evidence that Coello meets a standard.
