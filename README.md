# GRÉIAS — Simulated Digital Bank for Fintech QA

**Language:** **English** · [Português (BR)](./README.pt-BR.md)

[![API Suite (Newman)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/api_tests.yml/badge.svg)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/api_tests.yml)
[![E2E Suite (Playwright)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/e2e_tests.yml/badge.svg)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/e2e_tests.yml)
[![Performance Suite (K6)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/k6_tests.yml/badge.svg)](https://github.com/pbruzaca-qa/greias-fintech-qa/actions/workflows/k6_tests.yml)

> Educational QA environment. All accounts, credentials, balances, and transactions are 100% fictional.

A full-stack simulated digital bank built with **Next.js 14 (App Router)**, **React 18**, **TypeScript (strict)**, **Tailwind CSS**, and **REST API Route Handlers** for manual, exploratory, API contract, E2E browser, and performance/load QA engineering practice.

**Live Environment (Vercel):** [`https://greias-fintech-qa.vercel.app`](https://greias-fintech-qa.vercel.app)

> **Runtime & Session Isolation Architecture:** Each visitor operates in an **isolated sandbox** keyed by a strictly technical, anonymous `HttpOnly` cookie (`greias_session`, `SameSite=Lax`, `Secure` on HTTPS, signed with HMAC-SHA256 via Web Crypto API across Edge `src/middleware.ts` and Node.js `/api/*` — no cookie consent banner or personal data collection required). In `NODE_ENV=production`, `GREIAS_SESSION_SECRET` (minimum 32 characters) is **strictly required** and fails closed if missing; the deterministic local secret is restricted to `development` and `test`. Persistence uses a **Dual-Adapter** layer (`src/lib/session-store.ts`): **Upstash Redis** (`@upstash/redis`, 24-hour TTL) with a **distributed Redis lock** (`SET ... NX PX` + atomic Lua compare-and-delete release) across Vercel serverless instances, returning structured `HTTP 503` responses if Redis is unavailable or contended, and automatic fallback to an **in-memory LRU/TTL store** (24-hour TTL, 1,000-session cap) for local development and CI pipelines. All financial math runs strictly in integer cents.

---

## Implemented Capabilities

### Banking & Core SUT
- **Official Landing Page (`/`)**: Monochrome obsidian, ivory, and surgical sage identity (`"Banking, stripped to pure precision."`), vector `GreiasCardVisual` (`PERSEU B.`, `•••• 4821`, Perseus constellation), and direct module entry points (`01 Instant Transfers`, `02 Smart Card Control`, `03 Live Statement`).
- **Digital Onboarding (`/open-account`, `POST /api/accounts`)**: Client & server validation (`HTTP 422`), Tax ID format enforcement (rejecting repeated-digit patterns such as `111.111.111-11`), deposit boundaries (`$0.00` to `$100,000.00`), integer-cents arithmetic, `Idempotency-Key` support, and quick entry with the default `Perseu B.` account.
- **Account Workspace (`/workspace`)**: Tabbed banking cockpit synchronized with query string (`?module=overview|transfers|card|statement`), live available balance, and daily transfer limit progress bar.
- **01 Instant Transfers (`POST /api/transfers/pix`, `POST /api/transfers/wire`)**:
  - Pix (`$0.00` fee) across `EMAIL`, `TAX_ID`, and `EVP` keys with sandbox recipient directory lookup.
  - Wire (`$2.50` fee included in balance sufficiency checks).
  - Self-transfer prevention, `$5,000.00` per-transaction and `$10,000.00` daily cumulative limits, idempotency protection, and detailed receipts.
- **02 Smart Card Control (`/api/card/*`)**:
  - On-demand credential reveal (`POST /api/card/credentials`) so full PAN/CVV never leak on `GET /api/account`.
  - Freeze / Unfreeze (`PATCH /api/card/status`), invoice limit adjustments between `$100.00` and `$25,000.00` (`PATCH /api/card/limit`), simulated purchases (`POST /api/card/purchase`) logging `DECLINED` attempts, and invoice payment from checking balance (`POST /api/card/pay-invoice`).
- **03 Live Statement (`GET /api/statement`)**: Server-side filtering (`type`, `status`, `q`), accessible Transaction Inspector modal with raw JSON payload (`Esc` closes and restores focus), and CSV/JSON export.

### QA Practice Tooling & Platform Polish
- **Persistent Header & QA Utility Bar (`SiteHeader` + `QaUtilityBar`)**: Top controls available across all routes with `Reset environment` (`POST /api/reset`), `QA // Study Hub`, and `QA // Chaos Monkey` (switching dynamically to `QA // Chaos Active` when faults are enabled).
- **QA Study Hub (`StudyHubDrawer`)**: 7 built-in modules (`01 ABOUT & HOW TO USE`, `02 BUSINESS RULES` with one-click **Postman Collection `.json`** export covering all 13 API routes, `03 STUDY TRACKS` 13-item progress checklist persisted in `localStorage` under `"greias-lab-study-tracks-v1"`, `04 QA GUIDE`, `05 QA BOARD`, `06 DESIGN SPECS`, and `07 LAB COMMS` reacting dynamically when Chaos Monkey is active).
- **Chaos Monkey (`GET / PUT /api/chaos`, `ChaosMonkeyDrawer`)**: Master switch, artificial latency (`0` / `+1500 ms` / `+3500 ms`), forced `HTTP 500`, forced `HTTP 504`, forced `HTTP 429` (`Retry-After: 5`), `Bypass Client Validation`, `Disable Idempotency` (race-condition simulation), and intentional `Stale Balance UI Desync` bug-hunting mode, isolated per visitor session.
- **Visual Identity, Fonts & Editorial Details**: Self-hosted `.woff2` typography via `next/font/local` (`src/app/fonts/`) for deterministic offline/CI builds, pure-SVG Perseus constellation backdrop (`ConstellationBackdrop`) and matching card constellation (`GreiasCardVisual`), custom `404` page (`src/app/not-found.tsx`) with `data-testid` hooks, and minimalist `SiteFooter` with technical session transparency notice.
- **Technical SEO & Social Previews**: `src/app/sitemap.ts`, `src/app/robots.ts` (blocking `/api/`), and `src/app/opengraph-image.tsx` (`1200×630` PNG using `export const runtime = "edge"`).

---

## Automated Test Suites & CI/CD Quality Gates

All pull requests targeting `main` are protected by **Branch Protection Rules** requiring up-to-date branches and **4 mandatory status checks** (`Vercel`, `api-tests`, `e2e-tests`, and `k6-tests`). Each GitHub Actions workflow publishes a structured Markdown **Execution Summary** (`$GITHUB_STEP_SUMMARY`) and retains test artifacts.

| Suite | Tooling | Scope & Coverage | Workflow & Artifact |
| --- | --- | --- | --- |
| **API Contract & Chaos** | Newman (`newman@6`) + Postman | All 13 REST endpoints (`tests/postman/greias-api.postman_collection.json`), integer-cents validation, Pix/Wire idempotent replays, PAN/CVV masking, limits, Chaos Monkey (`500`, `504`, `429` with `Retry-After: 5`), and `BUG-GRE-002` regression | [`.github/workflows/api_tests.yml`](./.github/workflows/api_tests.yml) (`newman-api-reports`) |
| **Browser E2E & Accessibility** | Playwright (`@playwright/test`, Chromium) | **8 spec files / 23 tests** (`tests/e2e/`, `workers: 1`): Landing & Reset, Onboarding/KYC, Pix & Wire Transfers, Card Control & `BUG-GRE-003`, Live Statement Filters/Inspector/Exports, Study Hub `Esc`/focus, Chaos Monkey (`BUG-GRE-002`, `422` bypass, `Stale Balance`), and multi-visitor **Session Isolation & Same-Session Concurrency** (`session-isolation.spec.ts`) | [`.github/workflows/e2e_tests.yml`](./.github/workflows/e2e_tests.yml) (`playwright-e2e-reports`) |
| **Performance & Load** | Grafana k6 | `tests/k6/smoke.js` (2-VU sanity) and `tests/k6/load.js` (3 concurrent/sequential scenarios: 10-VU `read_heavy_baseline`, 5-VU `pix_write_concurrency` with `$0.01` writes + `Idempotency-Key` `200` replay verification, and 20-VU `post_write_burst` stressing `O(n)` ledger scans), enforcing `0%` HTTP error rate and `p95`/`p99` SLA thresholds | [`.github/workflows/k6_tests.yml`](./.github/workflows/k6_tests.yml) (`k6-performance-reports`) |

---

## Verified Production Baseline (Vercel)

- **Cross-device / Locale Smoke Check**: Validated on desktop and mobile devices (English & Portuguese browser locales, including Chrome manual translation resilience).
- **Chrome DevTools Network (Production `/`)**: 19 requests, `281 kB` transferred, `715 kB` resources, Finish `1.51 s`, `DOMContentLoaded` `439 ms`, Load `987 ms`.
- **Lighthouse (Production `/`)**: Performance `100`, Accessibility `95`, Best Practices `100`.

---

## Running Locally

> On Windows PowerShell, use `npm.cmd` and `npx.cmd` (e.g., `npm.cmd run typecheck`, `npm.cmd run test:e2e`).

### Environment Variables
- **Development (`npm run dev`)**: Zero external configuration required (uses the in-memory LRU/TTL store and a dev-only deterministic signing secret).
- **Production Server (`npm run start` / Vercel)**:
  - `GREIAS_SESSION_SECRET` — **Required** when `NODE_ENV=production` (minimum 32 characters; fails closed with `HTTP 500 SESSION_CONFIGURATION_ERROR` if missing). For local `npm run start` verification (Newman / k6), set it in `.env.local` (git-ignored) or in your shell session.
  - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` *(or `KV_REST_API_URL` and `KV_REST_API_TOKEN`)* — Optional locally (defaults to in-memory LRU/TTL); configured on Vercel Production/Preview for shared persistence and distributed locking across serverless instances.

### 1. Build & Start Application

```bash
npm install
npm run typecheck
npm run build
npm run dev # Development mode on http://localhost:3000 (zero-config)
# or (with GREIAS_SESSION_SECRET set in .env.local or shell):
npm run start # Production server on http://localhost:3000 (recommended for K6 / Newman)
```

### 2. Run API Contract Suite (Newman)

With the production server running (`npm run start`):

```bash
npx --yes newman@6 run tests/postman/greias-api.postman_collection.json \
  -e tests/postman/greias-local.postman_environment.json
```

### 3. Run Browser E2E Suite (Playwright)

```bash
npx playwright install chromium
npm run test:e2e
# Optional interactive modes:
npm run test:e2e:headed
npm run test:e2e:ui
npm run test:e2e:report
```

### 4. Run Performance & Load Suite (Grafana k6)

Requires [Grafana k6](https://k6.io/docs/get-started/installation/) installed locally (`winget install GrafanaLabs.k6` on Windows) and the production server running (`npm run start`):

```bash
npm run test:k6:smoke # 2-VU smoke sanity check (10s)
npm run test:k6 # Full 3-scenario load suite + reports/k6-summary.json
```

---

## QA Documentation & Artifacts

- [`QA_PLAYBOOK.md`](./QA_PLAYBOOK.md) — Seed credentials, REST API surface, Study Hub / Postman workflow, curated scenarios, and automated suites overview (EN)
- [`docs/TEST_CATALOG.md`](./docs/TEST_CATALOG.md) — Formal traceable test case catalog (`GRE-001` to `GRE-025`) covering core banking, Chaos Monkey, bug regressions, platform UX/SEO checks, visitor session isolation, and same-session concurrency (EN)
- [`docs/bugs/bugs-log.md`](./docs/bugs/bugs-log.md) — Triage log separating real defects (`BUG-GRE-001` to `BUG-GRE-003`) from controlled Chaos Monkey fault injections (EN)
- [`docs/STUDY_LOG.md`](./docs/STUDY_LOG.md) — Incremental engineering and QA study journal with verified milestones and architectural trade-offs (EN)
- [`LICENSE`](./LICENSE) — All Rights Reserved (Portfolio Showcase & Technical Evaluation Only)