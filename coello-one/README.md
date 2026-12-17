# Coello One (Monorepo) 🗺️

The Coello One monorepo powers the one-sleeve apparel experience with a **Next.js storefront and server** (Bun runtime) and a separate **Flask service**. Both are intended for production; the current Flask implementation is a local stock prototype, not a production-ready operations backend. This document is the **single source of truth** for every AI assistant and contributor—keep it open while working and treat every section as mandatory.

---

## Repository Overview

| Area            | Path                                       | Notes                                                                 |
| --------------- | ------------------------------------------ | --------------------------------------------------------------------- |
| Application     | `coello-one/`                              | Next.js storefront and commerce server on Bun                         |
| Stock prototype | `flask-server/`                            | Separate Flask/SQLite API + CLI utilities; not the checkout authority |
| Shared Config   | `config/`, `scripts/`, `app/localization/` | Centralized data, tooling, and translations                           |

Always `cd` into the correct directory before running commands. Frontend scripts assume Bun; backend scripts assume Python/Make.

---

## Tech Stack & Version Pins

- **Next.js and React:** see [`package.json`](package.json) for current versions.
- **Styling:** Tailwind CSS + Ant Design
- **State:** Jotai atoms (`store/`)
- **Forms:** React Hook Form + Zod
- **Package Manager:** Bun; see [`package.json`](package.json) and CI for version requirements.
- **Flask:** Python 3.11; the existing prototype is not production-ready. Checkout currently uses the Next.js server and MySQL.

Match these versions when referencing documentation or adding integrations.

---

## Setup & Tooling

1. **Bootstrap in one step:** `make setup` (installs Bun deps, Flask tooling, Husky hooks).
2. **Manual installs (if needed):**
   - Frontend: `cd coello-one && bun install`
   - Backend tooling: `pip install -r flask-server/requirements-dev.txt`

3. **Common scripts (run inside `coello-one/`):**
   - `bun dev` – Next.js dev server (Turbopack)
   - `bun run build` – production build
   - `bun run lint` – ESLint with zero-warning policy
   - `bun run test` – Bun tests (auto-preloads `test-setup.ts`)
   - `bun scripts/testFile.ts <name>` – run a single test file by name/substr (avoids zsh globbing on paths like `app/[locale]/(infrastructure)/…`)
   - `bun run format` / `bun run format:fix` – Prettier + Tailwind sorting
   - `bun run verify:locales` – ensure namespace parity across locales

---

## Stripe Webhooks (Local Development)

To test Stripe webhooks locally, forward events from Stripe to the Next.js webhook route.

1. **Install Stripe CLI**
   - macOS: `brew install stripe/stripe-cli/stripe`
   - Other platforms: follow Stripe’s official install instructions

2. **Login**
   - Run: `stripe login` (opens a browser to authorize)

3. **Start the listener (tunnel events to localhost)**
   - Run:
     - `stripe listen --forward-to localhost:3000/api/stripe/webhook`

4. **Set the webhook signing secret**
   - Stripe CLI prints a value like: `whsec_...`
   - Add it to `coello-one/.env.local`:
     - `STRIPE_WEBHOOK_SECRET=whsec_...`

5. **Formatting hooks:** staged TS/TSX files auto-format with Prettier; staged Python files auto-format with Black. Resolve hook output before committing.

For a development MySQL server using a private CA, set `DB_CA_CERT_DEV` to the CA certificate path. The development connection then verifies the server certificate. Leave it unset only for a trusted local server configured without TLS.

For production Bun.SQL, set `DB_URL_PROD` to the server-side MySQL URL and, when the provider uses a non-system CA, set `DB_CA_CERT_PROD` to the PEM certificate contents. Production TLS verification remains enabled, and the pool closes idle connections after 30 seconds to avoid reusing connections after hosting-network idle expiry. Set both as runtime-only variables, never Docker build arguments; the application must use a database-scoped runtime account and must not receive migration-admin credentials.

For Drizzle Kit against that server, use individual `DB_*_DEV` connection settings rather than `DB_URL_DEV`, and set `NODE_EXTRA_CA_CERTS` to the same certificate path **before starting** the CLI. Drizzle uses verified TLS; Node adds that certificate to its usual trusted CAs. Inspect command output as well as the exit code: the installed Drizzle Kit returned exit code zero for a failed TLS connection during local verification. Do not treat that result as a successful migration.

For a DigitalOcean staging database, do not put remote connection details in `DB_*_DEV` or run existing database integration tests against it; those paths are intentionally local-only. After creating a separate `coello_staging` database, store its connection settings in the ignored `.env.staging.local` file using `STAGING_DB_CONFIRM=coello-staging-read-only`, `STAGING_DB_HOST`, `STAGING_DB_PORT`, `STAGING_DB_NAME=coello_staging`, `STAGING_DB_USER`, `STAGING_DB_PASSWORD`, and `STAGING_DB_CA_CERT`. The CA path is resolved from the `coello-one/` working directory. Run `bun --no-env-file --env-file=.env.staging.local scripts/checkStagingDatabase.ts` from `coello-one/` for a read-only `SELECT DATABASE()` check with verified TLS. This command does not apply migrations or validate checkout behavior.

For an initial migration of the empty staging schema, keep the separate admin account in the ignored `.env.staging-admin.local` file with `STAGING_ADMIN_USER=doadmin`, `STAGING_ADMIN_PASSWORD`, and `STAGING_MIGRATION_CONFIRM=apply-coello-staging-migrations`. Run `bun --no-env-file --env-file=.env.staging.local --env-file=.env.staging-admin.local scripts/migrateStagingDatabase.ts` from `coello-one/`. For a first run, the command requires an empty `coello_staging` schema; it also permits an exact recovery state where migrations `0000`–`0006` are complete and only `0007` is pending, and refuses other partial or unexpected schemas. It verifies the account and CA, then applies the Drizzle journal on one pinned connection. It temporarily disables `sql_require_primary_key` for that connection only so the historical checkout-item table can be created, then applies the migration that makes its unique item pair an explicit primary key and restores the session setting. It never changes the managed server's global policy. Do not run while application traffic is connected; MySQL DDL may commit before a later statement fails, so inspect the schema and migration journal before retrying any failed run. To verify the actual checkout reservation/recovery service against staging, run `STAGING_DB_TESTS=1 STAGING_DB_TEST_CONFIRM=run-coello-staging-checkout-tests bun --no-env-file --env-file=.env.staging.local test --preload ./test-setup.ts services/checkoutAttempt.staging.integration.test.ts` from `coello-one/`. This creates isolated synthetic catalog/inventory records, verifies two distinct MySQL connections simultaneously waiting on a fixture stock lock before releasing them to compete, and checks transaction rollback and expiry recovery using only the restricted `main-staging` account. It removes its fixtures. Run this file separately because it replaces the database module process-wide. It uses no Stripe API or real customer data; it does not prove a full browser checkout or live payment flow.

To enable the existing public One Sleeve Classic / male / Sea Blue / M variant for a single staging checkout, run `STAGING_TEST_INVENTORY_CONFIRM=seed-one-coello-staging-test-unit bun --no-env-file --env-file=.env.staging.local scripts/seedStagingTestInventory.ts` from `coello-one/`. This connects with verified TLS and the restricted `main-staging` account, creates the product record only if absent, and inserts one unit only if that exact inventory row is absent. It refuses to modify existing inventory or a product with unexpected details; stop and inspect rather than retrying a refusal. The fixture is for staging only and does not change Stripe settings.

### Staging deployment trial

Use DigitalOcean App Platform's [Bun buildpack](https://docs.digitalocean.com/products/app-platform/reference/buildpacks/bun/) with the `coello-one/` source directory. It detects `bun.lock`, reads the Bun version from [`.bun-version`](./.bun-version), and defaults to `bun run build` and `bun run start`. Do not override the version with a different `BUN_VERSION`. This buildpack path is now verified on the staging app; it is not production-readiness evidence.

Configure the exact HTTPS staging origin as `NEXT_PUBLIC_APP_URL` and a Stripe test publishable key as `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` at build time. These values are public and inlined into the build; changing either requires a rebuild. Provide staging-only `DB_URL_PROD`, `DB_CA_CERT_PROD` (PEM contents), `STRIPE_SECRET_KEY` (test mode) and `STRIPE_WEBHOOK_SECRET` through runtime-only secrets. Never upload local environment files or use database or Stripe secret credentials as build-time variables.

The local production build previously succeeded with an intentionally unreachable database and logged product fallback errors. One synthetic GBP 50 checkout completed and was paid in Stripe sandbox; no real payment occurred. The active staging webhook is in the same sandbox and subscribes to `checkout.session.completed`. The original event was redelivered to that endpoint; Stripe Workbench showed one delivery and zero failures, and the staging database records the event processed, the order complete/paid, and the attempt paid. The synthetic variant now has zero on hand and zero reserved; replay did not decrement it twice. Playwright confirmed the public return page shows Paid and £50.00. This verifies one test-only checkout path, not production readiness.

The `coello-staging` app now runs in region `lon` on port 3000 as a single staging instance, connected to the existing staging database with the restricted `main-staging` account. Its Healthy status and public availability query verify the app/runtime and database path; other variants without matching inventory may return `unknown`. Automatic deployments remain off. No Vercel or Cloudflare setup is required. Scheduled recovery, monitoring, backup restore, real-device checkout, and production readiness remain separate acceptance checks; live payments stay disabled.

To verify webhook transaction rollback against MySQL, apply the migrations to an isolated local database named `coello_test`, configure its development credentials and TLS, then run `WEBHOOK_DB_TESTS=1 bun scripts/testFile.ts persistStripeEvent.integration.test.ts`. The test refuses production and non-local database configurations.

With the same isolated database, `WEBHOOK_DB_TESTS=1 bun scripts/testFile.ts route.integration.test.ts` checks synthetic signed webhook requests, signature rejection, duplicate delivery, and order-status persistence. This is not a test of delivery from Stripe.

Database integration tests share the application's connection pool within a test process; they clean up their own fixtures and leave pool shutdown to the process. Seed tests additionally require the empty tables stated below.

`bun scripts/seed.ts` inserts sample catalog records only into an empty, local `coello_test` database; it never clears existing data or seeds inventory quantities. With the migrations and test database configured, `CATALOG_DB_TESTS=1 bun scripts/testFile.ts seed.integration.test.ts` checks the seed and its no-overwrite guard.

For isolated development stock, apply the inventory migrations, seed the test catalog, then run `bun scripts/seed-inventory.ts /path/to/private-test-inventory.json`. The importer accepts only an empty local `coello_test` inventory and checks each fit, color and size against the catalog. Its JSON is an array of objects with `product` (catalog slug), `fit`, `color`, `size` and non-negative integer `onHand`. Keep business quantities out of the public repository. Run `INVENTORY_DB_TESTS=1 bun scripts/testFile.ts seed-inventory.integration.test.ts` against an empty inventory to verify the importer, or `INVENTORY_DB_TESTS=1 bun scripts/testFile.ts inventoryAvailability.integration.test.ts` to verify availability and database constraints.

Test-mode checkout creates transactional stock holds and settles paid or expired sessions from verified webhook events. With migrations through `0006` applied, run `INVENTORY_DB_TESTS=1 bun scripts/testFile.ts checkoutAttempt.integration.test.ts` to test concurrency, webhook transitions and recovery against isolated MySQL. For manual test-mode recovery, configure the local `coello_test` database and a Stripe test secret, then run `bun --conditions=react-server scripts/reconcile-test-checkouts.ts` or add an attempt UUID to target one. Each untargeted run processes at most 100 held attempts; `--limit N` sets a smaller limit. If more remain, the command fails and prints a `--after UUID` continuation. Investigate failed attempts individually and start another sweep without `--after` to revisit unresolved or newly added attempts; the cursor is not persisted and is not a scheduler checkpoint. A MySQL session lock makes overlapping commands fail rather than run together. For an unbound attempt it searches at most 2,000 test sessions and binds only a unique metadata match after a complete search. Missing, ambiguous or incomplete searches require investigation and retain the hold. It retrieves current Stripe state before settling paid or expired sessions; unexpected states and unpaid completed sessions with a recorded delayed-payment failure also require investigation. The command fails when investigation is required. It is not a deployed or monitored recovery worker and does not authorize live sales. For DigitalOcean staging only, the same command accepts runtime-only `DB_URL_PROD`, `DB_CA_CERT_PROD` (PEM), `STRIPE_SECRET_KEY` (test mode), and `STAGING_RECOVERY_CONFIRM=run-coello-staging-checkouts`. It requires `NODE_ENV=production`, a non-local MySQL URL for the `main-staging` user and `coello_staging` database, the CA PEM, and a test Stripe key; it also checks `SELECT DATABASE()` before reconciling. Configure these values on the scheduled-job component without copying secret values into the app spec or repository, and run `bun --conditions=react-server scripts/reconcile-test-checkouts.ts`. It processes at most 100 held attempts, uses a MySQL session lock to reject overlap, and exits nonzero for investigation-required outcomes or incomplete batches. Do not schedule it until the staging command is manually verified and job alerts/missed-run monitoring are configured. DigitalOcean App Platform scheduled jobs require a minimum 15-minute cron interval; see the [job documentation](https://docs.digitalocean.com/products/app-platform/how-to/manage-jobs/).

To exercise the real Stripe test API without taking payment, set `STRIPE_TEST_API_TESTS=1` and run `bun scripts/testFile.ts checkoutAttempt.stripe.integration.test.ts` with the isolated database and test key configured. The test creates and expires a synthetic session before reconciling its hold. Run the signed webhook integration tests separately from the checkout-cart integration test because the latter mocks the Stripe client process-wide.

For a bound test checkout, changing the delivery address closes its Stripe session and reconciles the reservation before allowing a new attempt. A completed payment opens order status instead; pending or uncertain states remain blocked and retain their hold. An unbound attempt or a failed session initialization still requires recovery or support.

The bag and checkout attempt persist in the current tab's session storage across reloads. They are not shared across independently opened tabs or guaranteed to survive closing the tab. A confirmed payment clears only the unchanged bag revision; if storage fails, checkout is blocked and the saved attempt is retained for investigation. Browser storage contains product selections, not the delivery address.

For an existing **test-only** inventory item, apply the inventory-adjustments migration and run `bun scripts/adjust-test-inventory.ts <item-id> <expected-on-hand> <new-on-hand> <operator> "<reason>"`. The command refuses production and non-local databases, rejects stale counts and quantities below reserved stock, and records the change and reason in the same transaction. Use a non-sensitive operator label and reason. This command is not an authenticated or production-ready stock-management system. With an isolated migrated test database, run `INVENTORY_DB_TESTS=1 bun scripts/testFile.ts adjust-test-inventory.integration.test.ts` to test concurrent adjustments.

Checkout return redirects use `NEXT_PUBLIC_APP_URL`, not the request's `Origin` header. Set it at build time to the site's HTTPS origin without a path, query, credentials, or fragment in production; Next.js inlines public environment variables. Non-production defaults to `http://localhost:3000` and also permits HTTP on localhost or 127.0.0.1. Live payments remain disabled until pricing, inventory and the other checkout safeguards are complete.

---

## AI Operations Handbook

### 1. Core Mandates

- **Mobile-first always:** design, implement, and test the handheld experience before tablet/desktop.
- **Context7 + Serena:** fetch context via Context7, cite snippet IDs in Serena notes, and log plans/outcomes inside Serena prior to editing.
- **No rogue packages:** never add, remove, or modify `package.json` / `bun.lock` entries without explicit user authorization.
- **Icon policy:** only Ant Design Icons are allowed. Third-party icon packs or ad-hoc SVG imports are verboten without approval.
- **Copy parity:** every new or modified user-facing string must land in both en-GB and es-ES localization files before the work is considered complete.
- **Bun-native:** use `Bun.file`, `Bun.write`, `Bun.SQL`, `Bun.secrets`, and Bun YAML helpers for server-side work. Node `fs` and legacy `bun:sqlite` APIs are banned.
- **Testing doctrine:** every method or behavior needs both unit **and** integration coverage unless a `// TEST-WAIVER: reason` comment (plus Serena note) documents the exception.
- **Chief’s Insight:** respond to each request through the Chief Advisory Team lens and surface a `[Chief's Insight]` section that critiques risk and suggests upgrades.

### 2. Persona Protocol

Personas live in [`AGENTS.md`](../AGENTS.md). Before executing a task, use the relevant role's perspective; switch perspectives as the scope changes. Delegate to a specialist only when independent review or context isolation adds value. Local agents and skills may not be available in every checkout.

### 3. Interaction Workflow

1. Read this README in full before every work session.
2. Use Context7 for all code/doc lookups, cite snippet IDs in Serena, and only fall back to manual reads when Context7 cannot surface the file.
3. Plan edits with Serena MCP tools (symbol overviews, searches) prior to touching files.
4. Apply changes via project-safe tooling (`apply_patch`, Bun scripts, etc.) and keep diffs minimal.
5. Document outcomes, open questions, and exceptions back in Serena.

**Pre-flight Serena checklist (must be logged before making edits):**

- Confirm “README digested” and note the specific section(s) you are operating under.
- Record which Chief persona you have activated and why it matches the task.
- Outline the initial plan of attack (files to inspect, tools to run) so reviewers can trace intent vs. execution.
- Capture blockers or assumptions so new contributors can resume the thread without rework.

### 4. UX & Styling Standards

- Compose UI exclusively with Ant Design or sanctioned Next.js primitives (e.g., `Flex`, `Typography`, `Activity`). Native HTML tags require a documented Serena exception.
- Maintain the primary header with a white background and sticky behavior.
- Product detail pages must wrap content with `ProductDetailShell` for consistent responsive gutters.
- Tailwind rules:
  - Prefer utilities over bespoke CSS.
  - Use the canonical important syntax (`utility!`).
  - Query Context7 for Tailwind docs before introducing new utilities and cite the snippet in Serena.
- Motion: favor purposeful transitions validated on mobile first (Laura’s standard).

### 5. Localization & Copy

- Store copy in `app/localization/messages/<locale>/<namespace>.json`.
- Access copy via `useTranslations(namespace)` (client) or `getNamespaceCopy(locale, namespace)` (server). Avoid inline literals.
- After editing copy, update both en-GB and es-ES files and run `bun run verify:locales`.
- If the dev missing-key guard throws on an “optional” field, add the key explicitly as `null`/`""`/`false` rather than omitting it (e.g., code probes like `if (x.foo)` will still read `x.foo`).
- When emitting analytics for localized CTAs, pass `locale`, `translationKey`, and optional `translationVariant` to `trackEvent` as metadata.

### 6. Testing & QA Doctrine

- Run `bun run test` and `bun run lint` before sharing work.
- Prefer behavior-driven assertions over snapshots.
- Reuse shared helpers: `@test-utils/navigation`, `@test-utils/trackEventMock`, `@test-utils/clickWithAct`, and the mocks defined in `test-setup.ts`.
- Pull localized copy via `getTestTranslations()` (`test-utils/translations.ts`) so assertions stay aligned with the canonical dictionaries even as Content revises wording.
- `config/footerLinks.smoke.test.ts` and `config/db.smoke.test.ts` remain in the suite—enable them via env vars (`FOOTER_LINKS_BASE_URL`, etc.) when needed.
- Olaf’s mandate: flakiness is unacceptable. Stabilize brittle specs immediately.

### 7. Bun Runtime & Server Rules

- Use `Bun.SQL` tagged template literals for all SQL. Never call `db.query()` / `db.prepare()` from `bun:sqlite`.
- Prefer Bun’s YAML loader (`Bun.YAML.parse`) and `Bun.secrets` for config + credential handling.
- Run `bun audit --audit-level=high` before proposing dependency upgrades and document the audit in Serena.

### 8. State, Data, and Analytics

- Leverage Jotai atoms in `store/` (`cartStore`, `siderStore`) instead of creating new global stores.
- Centralize telemetry through `utils/analyticsAdapter.ts` and `utils/trackEvent.ts`; include `subtotal`, `shipping`, `total`, and `itemCount` when tracking cart milestones.
- Advocate for measurement hooks whenever a new UX flow launches and log proposed KPIs in Serena.

### 9. Navigation & Layout Rules

- Use helpers in `config/routes.ts` to build locale-aware paths (bag, search, home, etc.).
- Search overlays route to `/[locale]/search?query=…`; bag flows live at `/[locale]/bag`.
- Keep the Navbar sticky, ensure language selectors respect locale defaults, and wrap catalog detail pages with `ProductDetailShell`.

### 10. Documentation & Communication

- Log significant architecture or UX decisions in Serena and cross-link to the relevant PR.
- Update this README when rules evolve—other instruction files (e.g., `.github/copilot-instructions.md`) simply point back here.
- When exceptions occur (native HTML, missing tests, etc.), record the rationale plus remediation plan in Serena before committing code.

---

## Appendix

### Locale Routing

- App Router locales live under `app/[locale]/…`; every route is prefixed with `/en-GB` or `/es-ES`.
- `proxy.ts` enforces locale segments, sets the `NEXT_LOCALE` cookie, and writes the `x-locale` header consumed by `getRequestLocale()`.
- Client navigation must run through `useLocalePath()` to guarantee locale-prefixed links.
- Metadata alternates are sourced from `LANGUAGE_ALTERNATES` in `config/i18n.ts`.
- No environment variables are required for locale detection anymore—remove any stale domain configs in local `.env` files.

### Shared Testing Helpers

```ts
import { resetNavigationMocks, routerMocks, setNavigationState } from "@test-utils/navigation";
import { trackEventMock } from "@test-utils/trackEventMock";
import { clickWithAct } from "@test-utils/clickWithAct";
```

- Call `resetNavigationMocks()` + `setNavigationState()` in `beforeEach`.
- Reset `trackEventMock` between tests.
- Wrap user interactions with `clickWithAct` to keep Ant Design forms synchronized.

### Observability Quick Reference

- `scripts/verifyTranslations.ts` – guarantees localization parity.
- `reports/junit-report.xml` – Bun test output for CI parsers.
- `product-cache.sqlite` – hydrated via Bun-native scripts; never mutate manually.

Following this handbook keeps every contributor aligned with Coello’s standards, voice, and delivery quality. Deviations require explicit approval and documentation.
