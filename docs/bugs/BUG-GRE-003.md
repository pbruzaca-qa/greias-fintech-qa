# BUG-GRE-003 — Duplicated CVV Mask When Revealing and Hiding Card Credentials

- **Status:** `FIXED / VERIFIED`
- **Severity:** Medium (visual defect / inconsistent display of sensitive fictional data)
- **Discovered in:** Manual functional testing in `02 Smart Card Control`

## Environment
- Route: `/workspace?module=card`
- Module: `02 Smart Card Control` (`GreiasCardVisual`)

## Steps to Reproduce
1. Navigate to `/workspace?module=card`.
2. Observe the `CVV` slot rendered on the card visual.
3. Click **Reveal Credentials**.
4. Click **Hide Credentials**.

## Expected Behavior
- Hidden state: display exactly 3 mask dots (`CVV •••`).
- Revealed state: display only the 3 CVV digits (`CVV 842`).

## Observed Behavior
- When revealing credentials, the card displayed 3 mask dots alongside the 3 digits (`••• 842`).
- When hiding credentials again, the card displayed 6 mask dots (`••••••`).

## Root Cause
A static `•••` placeholder remained adjacent to the dynamic `{revealedCvv ?? "•••"}` expression inside the CVV slot of `src/components/GreiasCardVisual.tsx` during local Block 3 integration.

## Fix & Verification
- Removed the redundant static dots inside `data-testid="card-cvv-display"`, leaving only `{revealedCvv ?? "•••"}`.
- Verified manually and covered by automated regression in Playwright (`tests/e2e/card-control.spec.ts`).
