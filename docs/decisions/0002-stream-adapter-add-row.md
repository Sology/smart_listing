# Stream adapter: adding a row

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 8: a stream response appends or prepends the added row and updates the counter. AC-24 says an added row appears where the current sort and filter place it. `append` and `prepend` put a row at the end or the start of the list, which is not always where sort and filter place it. The M0 proposal was to reload the results after every add; SL-2's reply amended it.

## Decision

After a row is added with `stream`, the server gives one of three answers:

- `prepend` or `append` of the row (plus the counter) when the row fits at the start or at the end of the current page;
- the reload action when the row belongs elsewhere (the package's `smart_listing_changed` action on `tickets_results`, which in a stream response to a row operation always reloads);
- only the counter update when the row does not match the current filter.

The frontend handles all three. AC-24 is reworded to cover them: an added row appears where the current sort and filter place it, or the list reloads so it does, or only the counter changes when the row does not match the filter.

## Rejected

- Always reload after an add (the M0 proposal): simple, but it throws away the cheap prepend/append cases.
- A server-computed before/after position of another row: needs the server to compute the position, outside the milestones.
