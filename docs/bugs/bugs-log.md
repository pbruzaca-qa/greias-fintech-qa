# Bug Triage & Defect Log — GRÉIAS Fintech QA

> This log applies strict QA triage separation: **controlled Chaos Monkey fault injections** (`HTTP 500`, `504`, `429`, `Bypass Client Validation`, `Stale Balance`, `Disable Idempotency`) are **never** logged as accidental product defects — they are on-demand training simulations.
> Only unexpected behaviors outside specification are recorded below as real defects.

## Real Defects Recorded

| ID | Title | Severity | Module | Symptom / Root Cause | Status | Report | Automated Guard |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `BUG-GRE-001` | DOM crash (`NotFoundError: removeChild`) when toggling Pix ↔ Wire with browser translation active | High | Instant Transfers / React UI | Unkeyed `<form>` swap + bare text nodes mutated by Chrome Translate `<font>` wrappers | `FIXED / VERIFIED` | [`BUG-GRE-001.md`](./BUG-GRE-001.md) | Manual exploratory regression |
| `BUG-GRE-002` | False negative on Chaos Monkey indicator when `/api/account` fails on load | Medium | `EnvironmentProvider` / Chaos Drawer | Reloading `/workspace` during HTTP 500 left `snapshot` as `null`, resetting indicator to inactive | `FIXED / VERIFIED` | [`BUG-GRE-002.md`](./BUG-GRE-002.md) | Newman (`tests/postman/`) & Playwright (`tests/e2e/chaos-monkey.spec.ts`) |
| `BUG-GRE-003` | Duplicated CVV mask on card visual when revealing (`••• 842`) and hiding (`••••••`) credentials | Medium | Smart Card / `GreiasCardVisual` | Residual static `•••` placed adjacent to `{revealedCvv ?? "•••"}` | `FIXED / VERIFIED` | [`BUG-GRE-003.md`](./BUG-GRE-003.md) | Playwright (`tests/e2e/card-control.spec.ts`) |

## Distinction: Controlled Fault Injections (Not Product Defects)

- **`CHAOS-500` / `CHAOS-504` / `CHAOS-429`:** Intentional HTTP errors injected by `applyChaosMiddleware` to test client error handling and balance atomicity.
- **`CHAOS-STALE-BALANCE`:** Intentional header balance freeze to practice UI-vs-API discrepancy reporting.
- **`CHAOS-RACE-CONDITION`:** Intentional `Idempotency-Key` bypass to reproduce duplicate-debit concurrency failures under latency.