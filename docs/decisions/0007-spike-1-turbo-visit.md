# Spike 1: history for programmatic frame loads

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Spike 1 (section 15): find a clean way to get history for programmatic frame loads before building the frame adapter. Search typing is not a link: the core sets `frame.src`, and then the frame's own attribute decides.

## Decision

The core loads a frame with `Turbo.visit(url, { frame, action })` (Turbo 8.0.0 and later). It gives the history described in section 5 for several lists on one page, with no own `fetch` or `history.*` calls. The core never sets a bare `frame.src`, because Turbo would reuse the action of the previous navigation.

The prototype that confirmed it goes into the repo as a system test. It is the evidence for AC-41, built in M1 and recorded here only.

## Rejected

- Toggling the frame's attribute to steer the action.
- `history.replaceState` next to Turbo (section 15).
