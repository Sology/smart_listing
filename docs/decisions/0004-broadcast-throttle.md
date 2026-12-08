# Broadcast: reload by default, stale as an option, throttled

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Spike 2 (section 15) was to measure the cost of reloads under frequent changes and decide the default and a throttle. AC-27 needs a bounded number of reloads under a burst (for example 50 changes in 5 seconds). AC-41 asks for the outcome of each spike on record.

## Decision

No spike-2 measurement. Both modes are built: `reload` is the default, `stale` is an option, and the throttle is configurable. The number for AC-27: at most 1 reload per 2 seconds during a burst, plus one final reload after the burst (SL-2 addition), so the list ends in the current state.

This file is the AC-41 record of spike 2.

## Rejected

A load measurement of reload against stale mode. If one is ever needed, it is done separately.
