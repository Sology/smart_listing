# The X-Smart-Listing header

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 15 proposed the `X-Smart-Listing` header so the server can render one list only, and asked to confirm the name and whether the backend will use it.

## Decision

The name stays. The package sends the header with every request it makes. The backend uses it to render only that list.

## Rejected

none
