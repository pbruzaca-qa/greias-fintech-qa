# Engineering & QA Study Log — GRÉIAS Fintech QA

Incremental record of architectural decisions, exploratory bug hunting, and QA automation milestones developed as a portfolio-grade fintech practice environment, sharing the same triage discipline as **Lab Gréias**.

## Chronological Milestones

### Block 0 — Planning & Architectural Scope
- Intentionally deferred an earlier 2D pixel-art island concept after identifying asset-production bottlenecks; prioritized building a real **testable banking system (SUT)** aligned with the official GRÉIAS visual identity.
- Selected **Next.js 14 (App Router) + strict TypeScript + Tailwind CSS** so a single codebase supports manual/exploratory testing, real HTTP network inspection (`201`, `400`, `422`, `429`, `500`, `504`), API contract automation, E2E browser testing, and load testing.

### Block 1 — Landing Page, Default Account (`Perseu B.`), Onboarding & Reset
- Implemented the official monochrome editorial palette (`#0A0A0A`, `#0E0E0E`, `#F2EFE9`, `#A6A29A`, `#9CB4A3` surgical sage).
- Built deterministic seed account `Perseu B.` (`$12,500.00`), `/open-account` flow with client/server validation, `Idempotency-Key` protection, and `POST /api/reset`.

### Block 2 — `01 Instant Transfers` (Pix & Wire) + `03 Live Statement` Baseline
- Enforced financial arithmetic strictly in **integer cents** to eliminate floating-point rounding drift.
- Differentiated payment rails: Pix (`$0.00` fee) vs. Wire (`$2.50` fee included in balance checks), self-transfer blocking, and `$5,000.00` per-transaction / `$10,000.00` daily cumulative limits.
- Found and fixed real defect `BUG-GRE-001` during exploratory testing with manual Chrome page translation enabled.

### Block 3 — `02 Smart Card Control`
- Enforced security boundary between `GET /api/account` (masked PAN, no CVV) and `POST /api/card/credentials` (on-demand reveal).
- Added card freeze/unfreeze (`FROZEN`/`ACTIVE`), invoice limit controls (`$100.00`–`$25,000.00`), purchase simulator recording `DECLINED` attempts in the ledger, and invoice payment.
- Found and fixed real defect `BUG-GRE-003` (duplicate CVV mask in `GreiasCardVisual`).

### Block 4 — Advanced `Live Statement` & Expanded Chaos Monkey
- Implemented server-side query filtering (`GET /api/statement?type=&status=&q=`), accessible raw-JSON inspector modal (`Escape` closes and restores focus), and CSV/JSON exports.
- Found and fixed real defect `BUG-GRE-002` (independent Chaos state sync via `GET /api/chaos` when `/api/account` fails under HTTP 500).
- Expanded Chaos Monkey with `HTTP 504 Timeout` and `Disable Idempotency (Race Condition)`.

### Phase B — Cliff Workbench Removal, `QaUtilityBar` & `StudyHubDrawer`
- Evaluated and removed an experimental coordinate-based "cliff workbench" landing page due to responsive fragility and dilution of direct banking entry.
- Restored the official banking Landing Page to `/` (keeping the Eye vector favicon in `src/app/icon.svg`), introduced the sticky `QaUtilityBar`, and built `StudyHubDrawer` (`QA // Study Hub`) with 7 modules (`01`–`07`), `localStorage` study checklists (`greias-lab-study-tracks-v1`), dynamic Chaos reactions in `07 LAB COMMS`, and one-click **Postman Collection (`.json`)** download covering all 13 REST routes.

### Phase C (C1, C2, C3) — Pure-SVG Perseus Constellation, SEO/OG, Vercel & Production Baseline
- **C1 (Pure Vector Visuals):** Replaced raster backgrounds with pure-SVG Perseus constellations (`ConstellationBackdrop` and `GreiasCardVisual`) following IAU star geometry with subtle broken guide lines.
- **C2 (`404`, Technical SEO & Open Graph):** Added custom editorial `404` (`src/app/not-found.tsx`), `sitemap.ts`, `robots.ts` (blocking `/api/`), and `opengraph-image.tsx` (`1200×630` PNG using `export const runtime = "edge"` to bypass Next.js `14.2.18` Windows `ImageResponse` font-path failures).
- **C3 (Vercel Deployment & Verified Baseline):**
  - Deployed continuously at [`https://greias-fintech-qa.vercel.app`](https://greias-fintech-qa.vercel.app), documenting that `globalThis` memory is ephemeral across serverless cold starts/instances (unlike continuous local `npm run dev` / `npm run start`).
  - Verified cross-device/locale behavior on desktop and mobile (EN & PT-BR).
  - **Production Baseline (Chrome DevTools & Lighthouse):** Network `19` requests, `281 kB` transferred, `715 kB` resources, Finish `1.51 s`, `DOMContentLoaded` `439 ms`, Load `987 ms`; Lighthouse **Performance `100`**, **Accessibility `95`**, **Best Practices `100`**.

### Post-Phase C — Editorial Footer & Astronomical Precision
- Added minimalist `SiteFooter` (`© 2026 Gréias Lab` · `No single look is enough.` · `GitHub`), loading true italic `Playfair Display` and tuning `silver`/`stone` contrast (> `5.8:1` WCAG AA on `#0A0A0A`).
- Restored Perseus left-arm stars (`μ Per` and `λ Per`) in `ConstellationBackdrop` and `GreiasCardVisual`.

### CI/CD Pipeline 1 — Offline Font Fix (`next/font/local`) & Newman API Suite (PR #1)
- Resolved CI `npm run build` failures from `next/font/google` by self-hosting 4 `.woff2` variable fonts (`Playfair Display` normal/italic, `Inter`, `JetBrains Mono`) in `src/app/fonts/` via `next/font/local` without blindly upgrading Next.js.
- Expanded `tests/postman/greias-api.postman_collection.json` (folders `00`–`06`) covering all 13 REST routes, validation `422` contracts, Wire/Pix idempotent replays (`200`), PAN/CVV security boundaries, Chaos Monkey (`500`, `504`, `429` with `Retry-After: 5`), and `BUG-GRE-002` regression.
- Delivered `.github/workflows/api_tests.yml` (`api-tests`) with production build, `/api/health` readiness gate, `newman@6`, `$GITHUB_STEP_SUMMARY`, and `newman-api-reports` artifacts.

### CI/CD Pipeline 2 — Playwright E2E Suite & Branch Protection (PR #2)
- Configured `@playwright/test` + Chromium (`playwright.config.ts`) with `fullyParallel: false` and `workers: 1` to respect the single in-memory `globalThis` store deterministically.
- Implemented **7 spec files / 20 E2E tests** in `tests/e2e/` (`smoke`, `open-account`, `transfers`, `card-control`, `statement`, `study-hub`, `chaos-monkey`), including browser regressions for `BUG-GRE-002` and `BUG-GRE-003`, `Escape`/focus-return accessibility checks, and CSV/JSON download verification.
- Delivered `.github/workflows/e2e_tests.yml` (`e2e-tests`) and enabled **Branch Protection Rules** on `main` requiring Pull Requests and up-to-date status checks.

### CI/CD Observability Upgrade — Editorial Execution Summaries (PR #3)
- Upgraded both `api_tests.yml` and `e2e_tests.yml` `$GITHUB_STEP_SUMMARY` reports to a restrained 100% Markdown editorial layout featuring top-level KPIs, Unicode health bars, real step-outcome pipeline stages (`steps.<id>.outcome`), per-area/group breakdowns, failure diagnostics, and direct artifact links.

### CI/CD Pipeline 3 — Grafana k6 Performance & Load Suite (PR #4)
- Designed `tests/k6/smoke.js` (2-VU / 10s sanity) and `tests/k6/load.js` (3-scenario load test peaking at 20 active VUs with a 32-VU allocated pool: `read_heavy_baseline`, `pix_write_concurrency` using `$0.01` writes + periodic `Idempotency-Key` `200` replay checks to avoid false daily-limit exhaustion, and `post_write_burst` 20-VU spike stressing `O(n)` in-memory ledger scans after Pix writes).
- Exported structured metrics via `--summary-export=reports/k6-summary.json` with explicit `summaryTrendStats` including `p(99)`.
- Delivered `.github/workflows/k6_tests.yml` (`k6-tests`) using `grafana/setup-k6-action@v1`, per-endpoint latency breakdown in `$GITHUB_STEP_SUMMARY`, and `k6-performance-reports` artifacts, then added `k6-tests` as a required check in `main` Branch Protection.

### Documentation Alignment & Portfolio Finalization (PR #5)
- Standardized `README.md`, `QA_PLAYBOOK.md`, `docs/TEST_CATALOG.md`, `docs/STUDY_LOG.md`, and `docs/bugs/*` in technical English matching the live application and all 3 CI quality gates.

## Optional Future Refinements
- Investigate the remaining 5 points in Lighthouse Accessibility (`95` → `100`) if desired.
- Upgrade GitHub Actions `@v4` steps / Node 20 runtime when coordinating future workflow maintenance.