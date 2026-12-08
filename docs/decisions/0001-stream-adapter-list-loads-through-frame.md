# Stream adapter: list loads go through the frame

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

The invariant (section 4) says the URL always matches the list state, and AC-35 forbids the frame, stream and broadcast adapters from calling `fetch`, `history.pushState` or `history.replaceState` directly. Section 3 has the stream adapter ask for `text/vnd.turbo-stream.html` into a plain div. Turbo 8.0.23 does not change the URL when a GET is answered with a Turbo Stream, so the stream adapter cannot keep the invariant (AC-06, AC-08) without its own `history.*` calls.

## Decision

With `stream`, a list loads the same way as with `frame`: the results container is a `<turbo-frame>`, and Turbo handles the URL and history. Turbo Streams stay for row operations (edit, add, remove) and the counter.

Spec consequences:

- Section 3: in the adapter table, the results container for `stream` is a `<turbo-frame>`, not a plain div.
- Section 5: the description of the stream adapter says so.
- Section 13, headers: list loads with `stream` no longer send `Accept: text/vnd.turbo-stream.html`.
- Section 13, responses: a list load with `stream` returns HTML with the frame, not `update` on `tickets_results`.

## Rejected

The alternative (option B in the M0 proposal): the stream adapter keeps the plain div and drives the URL through Turbo's internal history API. It can be done but is fragile across Turbo versions, and it would sit outside the milestones.
