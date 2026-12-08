# Turbo version floor

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 15: Turbo 8 for morphing in the broadcast adapter; check whether the frame and stream adapters can support older Turbo.

## Decision

Turbo 8.0.10 or later for all adapters. `Turbo.visit` with `frame` and `action` exists since 8.0.0 (decision 0007), and frame morphing on reload since 8.0.10.

## Rejected

Turbo 7.x: it has no clean way to handle history for the frame adapter. Support would be a separate estimate.
