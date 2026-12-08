# Coello One: System Design PRD

**Status:** Draft for product and engineering review

**Evidence:** Current working tree; verify again before implementation

**Scope:** Current repository and a proposed path to a dependable commerce MVP;
not a claim that the system is ready for production.

The [production launch PRD](./production-launch-prd.md) records the confirmed
checkout decisions, detailed delivery plan, acceptance evidence, and launch gates.

## 1. Product and scope baseline

Coello One presents one-sleeve apparel and related training content to customers
who want functional clothing that also expresses their identity. The desired MVP
lets a customer discover a product, choose a variant, review a bag, and
confidently complete a purchase on mobile or desktop.

This draft is based on the checked-in application routes, data schema, checkout
and stock handlers, tests, and repository documentation. It covers discovery,
localization, bag, checkout, inventory, order status, and supporting content.
Future AI coaching, wearables, personalization, and AR ideas are **out of scope**
until separately specified. Customer accounts, fulfillment, refunds, and
production infrastructure require explicit decisions; their existence is not
assumed from navigation or placeholder content.

### Actors and assumptions

- **Customer:** browses and purchases without an assumed account requirement.
- **Operator:** maintains catalog, stock, orders, and support processes; the
  administrative interface and operational ownership are not yet defined.
- **Payment provider:** processes payment and notifies the application
  asynchronously.
- **Confirmed product intent:** UK and EU launch, £5 flat delivery per order,
  tax-inclusive displayed prices, and cards initially. Country coverage,
  tax treatment, and logistics still need approval and implementation.
- **Assumption to validate:** initial supported languages are en-GB and es-ES.

## 2. User scenarios and testing

### P1: Discover and choose a product

**Why:** Customers must understand the product and whether a suitable variant is
available before buying.

**Independent test:** Browse the storefront in each supported locale, open a
product, select a variant, and inspect its information at mobile and desktop sizes.

1. Given a supported locale, when a customer browses and searches, then relevant
   product and content information is presented in that locale.
2. Given a product with stock information, when a customer selects a variant,
   then available and unavailable options are distinguishable without relying
   on color alone.

### P1: Review and pay for a bag

**Why:** Customers must know exactly what they are ordering and paying.

**Independent test:** In a test environment, add and change items, review all
charges, and complete or cancel checkout using provider test credentials.

1. Given a valid bag, when checkout starts, then the provider receives the same
   variants, quantities, currency, and charges the customer reviewed.
2. Given a payment failure or cancellation, when the customer returns, then no
   successful order is falsely reported and a recovery path is available.

### P1: Resolve payment and inventory

**Why:** The business must avoid overselling and losing or duplicating orders.

**Independent test:** Exercise concurrent stock requests and provider webhook
retries in isolation using test data, including an out-of-order notification.

1. Given competing purchases for limited stock, when they are processed
   concurrently, then confirmed allocations never exceed available stock.
2. Given a repeated or delayed payment event, when it is processed, then the
   resulting order state remains correct and the event is not double-applied.

### P2: Find help and understand delivery

**Why:** Clear information builds trust before and after purchase.

**Independent test:** Navigate delivery, contact, and returns information in both
locales and verify that links, accessibility, and published policy are accurate.

## 3. Requirements

The following are **target requirements**, not assertions of current behavior.

- **REQ-001:** Customers can browse products and search relevant product and
  training content in each supported locale.
- **REQ-002:** Customers can identify product variants, prices, and availability
  before adding an item to the bag; stock lookup failure is distinguishable from
  a confirmed out-of-stock result.
- **REQ-003:** Customers can add, remove, and change quantities of selected
  variants and see an itemized total.
- **REQ-004:** Checkout uses server-validated catalog prices, selected variants,
  quantities, shipping, taxes, and currency; the reviewed and charged amounts
  match.
- **REQ-005:** Customers receive an unambiguous pending, successful, cancelled,
  or failed purchase outcome, including a recovery path when a dependency fails.
- **REQ-006:** Inventory allocation and release prevent overselling and are
  reconciled with payment outcomes, retries, expiry, and cancellation.
- **REQ-007:** Verified payment notifications are processed idempotently and
  cannot regress a newer order state when events arrive out of order.
- **REQ-008:** Access to customer and order information is restricted to
  authorized parties, and retention and deletion policies are defined before
  launch.
- **REQ-009:** Critical customer journeys are keyboard operable, screen-reader
  usable, responsive, and available in en-GB and es-ES.
- **REQ-010:** Operators can detect and investigate checkout, payment,
  inventory, and integration failures without exposing secrets or unnecessary
  personal data.
- **REQ-011:** Before enabling live payments, the owner approves shipping, tax,
  refund, fulfillment, stock ownership, deployment, and incident procedures.

### Key entities

| Entity                       | Purpose                                                    |
| ---------------------------- | ---------------------------------------------------------- |
| Product and variant          | Catalog identity, presentation, variant options, and price |
| Bag                          | Customer-selected items and quantities before payment      |
| Inventory level and movement | Available and reserved stock, with adjustment history      |
| Checkout session             | Payment-provider transaction for a particular purchase     |
| Order and payment event      | Purchase state and its provider event history              |
| Locale and content           | Language-specific presentation and navigation              |

## 4. Current system design

```mermaid
flowchart LR
  C[Customer browser] --> N[Next.js storefront / Bun]
  N --> J[Jotai bag state]
  N --> M[(MySQL catalog and orders)]
  N --> K[(SQLite product cache)]
  N -->|stock read| F[Flask stock API]
  F --> S[(SQLite stock database)]
  N -->|create embedded session| P[Stripe Checkout]
  P -->|signed webhook| N
  N -->|persist events and order snapshot| M
```

| Boundary             | Observed implementation                                                                                          | Evidence                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storefront           | Locale-aware Next.js app; en-GB and es-ES; product, search, bag, checkout, and help routes                       | [i18n config](../coello-one/config/i18n.ts), [routes](../coello-one/app/)                                                                                                                                |
| Catalog              | MySQL via Bun SQL; product and variant schema; separate SQLite product cache                                     | [database config](../coello-one/config/db.ts), [schema](../coello-one/lib/drizzle/schema.ts), [product service](../coello-one/services/productsService.ts)                                               |
| Bag                  | Client-side Jotai state, totals, and variant choices                                                             | [cart store](../coello-one/app/store/cartStore.ts)                                                                                                                                                       |
| Payments             | Next.js creates embedded Stripe sessions, verifies webhook signatures, and persists event/order records in MySQL | [session endpoint](../coello-one/app/api/checkout/session/route.ts), [webhook](../coello-one/app/api/stripe/webhook/route.ts), [persistence](../coello-one/app/api/stripe/webhook/persistStripeEvent.ts) |
| Stock                | Flask API reads and adjusts a separate SQLite stock store; product page has a stock-read integration             | [Flask app](../flask-server/app.py), [stock action](../coello-one/app/%5Blocale%5D/%28infrastructure%29/%28products%29/one-sleeve-classic/actions.ts)                                                    |
| Local infrastructure | Compose defines MySQL; backend and frontend have independent setup                                               | [Compose](../docker-compose.yml), [backend guide](../flask-server/README.md)                                                                                                                             |

The diagram is a repository-level view, not a deployment diagram. Hosting,
network boundaries, backup, production secrets, and operational ownership
remain decisions, not established facts.

### Material gaps and risks

1. **Checkout is not yet a faithful bag checkout.** The current session endpoint
   creates a fixed product, quantity, and shipping amount, rather than consuming
   the selected bag. The bag has different shipping rules. Resolve price,
   shipping, tax, and item reconciliation before live payments.
2. **Inventory is not yet an end-to-end purchase guarantee.** The inspected
   storefront integration reads stock, while reservation/release endpoints are
   separate; the session endpoint does not reserve stock. Establish a single
   authoritative inventory lifecycle and a recovery/reconciliation strategy.
3. **Payment event order needs a defined invariant.** Events are keyed by event
   ID, but the order upsert applies arriving session state. Verify and handle
   out-of-order delivery, duplicate effects, and partial persistence.
4. **Trust boundaries require launch review.** Review stock mutation
   authorization, checkout return-origin validation, order lookup access,
   webhook payload retention, and personal-data handling; this is a risk
   register, not a completed security audit.
5. **Support flows are not yet reliable.** The contact and returns forms show
   success without submitting a request; the returns form also claims an email
   and label were sent. Replace these claims or implement and verify delivery.

## 5. Proposed design direction

- Keep the existing modular monolith until usage and ownership justify splitting
  services. Define contracts between catalog, checkout, payment, and inventory
  before selecting new infrastructure.
- Calculate authoritative purchase amounts on the server from validated product
  identifiers. Do not trust browser totals. Implement the confirmed flat
  shipping and tax-inclusive display policies using approved tax treatment.
- Model checkout and stock allocation as explicit states with idempotent
  operations, expiry, and a scheduled recovery worker. MySQL is the selected
  inventory authority; transaction boundaries and scheduler remain to be designed.
  Live checkout is blocked until the scheduler is deployed and verified.
- Treat provider notifications as asynchronous and at-least-once. Verify
  signatures, deduplicate effects, handle out-of-order state changes, and
  monitor failures.
- Define least-privilege access, data minimization, retention, backups, recovery,
  privacy/consent, and production deployment separately before launch.
- Use privacy-conscious, consent-appropriate telemetry with defined owners and
  meaningful failure signals; do not assume analytics dispatch is a reporting
  platform.

## 6. Success criteria

These are **proposed acceptance targets**, not measured baselines or service
level commitments. Validate with the product owner before using them as gates.

- **SC-001:** In a test environment, 100% of a representative set of purchases
  charge the exact reviewed items, quantities, currency, and total.
- **SC-002:** In concurrent test scenarios, no confirmed allocation exceeds
  available stock; duplicate payment events cause no duplicate allocation.
- **SC-003:** All critical browse-to-checkout scenarios pass keyboard and
  screen-reader checks at a 320 CSS-pixel viewport and desktop, in both locales.
- **SC-004:** At least 90% of participants in a small usability study can
  independently find a product and reach a reviewed checkout within three minutes.
- **SC-005:** Every failed or delayed payment/inventory integration in staged
  fault-injection tests produces an actionable signal and a recoverable state.

## 7. Decisions and sequencing

1. **Before implementation:** resolve country coverage, applicable tax treatment,
   fulfillment and returns ownership, and customer account policy. Decide
   whether bag persistence is required.
2. **Before live checkout:** implement MySQL inventory and its reservation
   lifecycle, authoritative pricing, order state transitions, a deployed and
   monitored scheduled recovery worker, access controls, and provider
   test-mode end-to-end coverage.
3. **Before release:** approve hosting, backups, recovery, privacy/retention,
   observability, and operational playbooks; validate on real mobile devices
   and assistive technology where available.
4. **After baseline:** measure performance and conversion; prioritize further
   improvements from observed customer problems rather than speculative scale.
