# BUG-GRE-002 — False Negative on Chaos Monkey Indicator During `/api/account` Outage

- **Status:** `FIXED / VERIFIED`
- **Severity:** Medium (loss of observability for active fault injection)
- **Discovered in:** Manual resilience testing while reloading `/workspace` with `Force HTTP 500 Outage` enabled

## Environment
- Route: `/workspace?module=statement`
- Precondition: `Force HTTP 500 Outage` enabled in Chaos Monkey

## Steps to Reproduce
1. Open the `QA // Chaos Monkey` drawer and enable `Force HTTP 500 Outage`.
2. Reload the page in the browser (`F5`).
3. Observe the `/api/account` error banner and inspect the Chaos Monkey toggle button in the top `QaUtilityBar`.

## Expected Behavior
Even when `/api/account` returns `500`, the toggle button must remain amber displaying **`QA // Chaos Active`** and the drawer must reflect active switches so the user can recover.

## Observed Behavior
The page correctly displayed the account loading error, but the Chaos button reverted to gray **`QA // Chaos Monkey`** (appearing disabled).

## Root Cause
`ChaosMonkeyDrawer` derived its state from `snapshot?.chaos`. When reloading failed on `GET /api/account`, `snapshot` remained `null`, causing the UI to fall back to `enabled: false`.

## Fix & Verification
- Added independent `chaos` state in `src/components/EnvironmentProvider.tsx`, synchronized via `GET /api/chaos` (an endpoint exempt from injected HTTP outages).
- Added automatic `/api/account` refresh when disabling `Force HTTP 500`, `504`, `429`, or `Stale Balance`.
- Verified manually and covered by automated regression tests in Newman (`tests/postman/greias-api.postman_collection.json`) and Playwright (`tests/e2e/chaos-monkey.spec.ts`).