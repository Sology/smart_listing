# Server-Sent Events come later

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 15 proposed Server-Sent Events as a channel of the broadcast adapter, not a separate adapter, and left it unconfirmed.

## Decision

In v1 the broadcast adapter works only over Action Cable (`turbo_stream_from`). SSE is a later channel of the same adapter, so it can be added without changing the API. The SSE mentions in sections 3 and 5 are marked "later (0003)".

## Rejected

none
