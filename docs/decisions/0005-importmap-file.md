# The importmap file

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

AC-39: the package works through importmap from the file shipped in the gem and through npm with a bundler (for example esbuild).

## Decision

The prebuilt importmap file is built here and tested in the demo app through importmap. The npm plus bundler path (esbuild) is tested separately. Packaging the file into the gem belongs to the Ruby side; the final check on the real gem happens with the backend step (0006).

## Rejected

none
