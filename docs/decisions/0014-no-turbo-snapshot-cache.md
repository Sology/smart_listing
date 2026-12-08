# No Turbo snapshot cache on a page with a list

Date: 2026-12-03 · Status: accepted · Issue: SL-2

## Context

Section 5 says back and forward restore the whole page from the URL. By default Turbo shows a cached snapshot on "back" instead of asking the server. In the prototype, after frame visits, this showed the right URL with the wrong list content.

## Decision

The core calls `Turbo.cache.exemptPageFromCache()` only when the page has a list with a URL key. Each step back then asks the server, as section 5 describes. It is documented in the package README and can be turned off. Recorded here only; the code comes in M1 and later. Section 13 does not change.

## Rejected

none
