# How three criteria are read

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

AC-05, AC-15 and AC-35 have wording that needs a reading to be checkable.

## Decision

- AC-05: "no open connections" means the package's own subscription is closed. The shared Action Cable socket belongs to the application.
- AC-15: with the `none` adapter the result is "n/a", because every reload is a full page load.
- AC-35: the runtime spy counts calls made from the package's code, not from inside Turbo (Turbo itself calls `fetch` when it loads a frame).

## Rejected

none
