# Selection checkboxes after a reload

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 7: the selection survives frame and stream reloads because the controls and the root sit outside the results container. The row checkboxes sit inside the container, which is replaced.

## Decision

The server always renders the row checkboxes unchecked. After every reload the core restores `checked` from the selection in memory.

## Rejected

none
