# Environment

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 12 leaves the language to the developer: TypeScript, or plain JavaScript (ESM) with JSDoc checked by `tsc --checkJs`.

## Decision

- TypeScript, published as ESM with type definitions (`.d.ts`).
- Rails 8, Ruby 3.4, Chrome.
- System tests: Cuprite. CI: GitHub Actions (unit tests, system tests and the size budget).

## Rejected

none
