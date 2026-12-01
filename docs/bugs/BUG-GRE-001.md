# BUG-GRE-001 — `NotFoundError: removeChild` When Toggling Pix and Wire with Browser Translation Active

- **Status:** `FIXED / VERIFIED`
- **Severity:** High (unhandled runtime crash breaking the view)
- **Discovered in:** Manual exploratory testing with Google Chrome page translation enabled

## Environment
- Browser: Google Chrome (Windows) with manual page translation (EN → PT-BR) active
- Route: `/workspace?module=transfers`

## Steps to Reproduce
1. Navigate to `/workspace?module=transfers`.
2. Enable Google Chrome page translation (English → Portuguese).
3. Switch back and forth between **Pix Transfer** and **Wire Transfer**.

## Expected Behavior
The UI should switch cleanly between the Pix and Wire forms without throwing DOM exceptions.

## Observed Behavior
The application crashed intermittently with an unhandled error overlay:
`NotFoundError: Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.`

## Root Cause
Chrome Translate wraps bare text nodes in `<font>` elements, mutating the DOM tree outside React's control. Because the Pix and Wire forms shared the same `<form>` position without distinct `key` attributes — and contained conditional text nodes without wrapping `<span>` elements — React attempted to remove text nodes that Chrome had already reparented.

## Fix & Verification
- Added explicit `key` attributes (`receipt-view`, `pix-form`, `wire-form`) and wrapped dynamic text segments in `<span>` inside `src/components/InstantTransfersPanel.tsx` and `src/components/ChaosMonkeyDrawer.tsx`.
- Intentionally avoided disabling translation via `translate="no"` on `<html>` so QA translation resilience testing remains possible.
- Re-tested toggling Pix ↔ Wire with translation enabled and disabled: crash eliminated.