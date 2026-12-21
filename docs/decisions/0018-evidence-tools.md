# Evidence tools for the M1 acceptance criteria

Date: 2026-12-08 · Status: accepted (project owner, SL-70, 2026-12-21) · Issue: SL-67

## Decision

Each M1 criterion has one kind of evidence, reported in the PR table from section 16 (ID | result | evidence).

| AC | Evidence |
|---|---|
| AC-02 | System test in `demo/` with the `rack_test` driver (no JavaScript): every control produces the correct page through plain links and form GET |
| AC-04 | System test with Cuprite: a list inserted later (Turbo Stream, modal) binds with no call from the application |
| AC-06 | System test with Cuprite: after a sequence of control changes, the current URL opened in a new session shows the same rows and control values |
| AC-12 | Package unit test, plus one Cuprite system test in the demo |
| AC-16 | System test with Cuprite: direction toggles and `aria-sort` is set |
| AC-17 | System test with Cuprite: an unknown element with `data-smart-listing-control` and a name joins the list state |
| AC-30 | Package unit test with a test adapter kept in the repo, written only against the public contract |
| AC-37 | Runtime spy: a Cuprite test wraps `addEventListener` before the package loads and compares the count for a 10-row and a 500-row list |
| AC-38 | CI step: `package.json` has no `dependencies`; Turbo and Stimulus are `peerDependencies` |
| AC-44 | Request spec in `demo/`: a parameter outside the contract is rejected |
| AC-45 | CI step: the stub references no `SmartListing::` constant; README section in `demo/` names the stub the reference implementation of the contract |

- Package unit tests run in Vitest with happy-dom, in the CI set up in SL-7.
- System and request tests run in RSpec in `demo/spec`: Cuprite for criteria that need JavaScript, `rack_test` for the no-JavaScript one.
- A screen recording is not evidence for any M1 criterion. It is used only at the M1 handover (SL-16) to support the owner's spot-check.

## Rejected

- Cuprite for AC-02: it always runs JavaScript, so it cannot prove the no-JavaScript path.
- Counting listeners through the browser's DevTools API for AC-37: tied to Chrome, while the spy measures exactly the listeners the package adds.
- Recordings as evidence: not repeatable in CI.
