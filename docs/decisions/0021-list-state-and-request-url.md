# List state and the request URL

Date: 2026-12-22 · Status: accepted (developer, SL-73, 2026-12-22) · Issue: SL-73

## Context

Section 4 says the core reads state from the controls and the current URL. That leaves gaps: a change made while a load is in flight, fields that are never replaced, and default values the frontend has no way to know. Section 3 also named the search field `q`, while section 13 requires `tickets[q]`.

## Decision

### Building the URL

1. **Base URL:** the URL of the load in flight, or `location` when there is none. Without this, a sort clicked just before a filter change would be lost, because `location` does not have it yet. The in-flight URL lives only as long as the load.
2. **Fields:** the values of all the list's form controls are written over the base.
3. **The control used:** a link or button changes only its own parameter. A page link gives the page number, not its whole `href`, whose other parameters may be old.
4. **Page:** goes back to 1 when search, a filter or per-page differs from the base, whatever was clicked. Example: Ania types "fak" and clicks page 2 before the debounce ends; she gets page 1 of "fak". Sort alone does not change the page.
5. **Clean-up:** empty values and defaults are removed. Other lists' parameters are not touched.

### Names

A control's `name` is the exact URL parameter: `tickets[q]`, or `q` with an empty URL key. The core adds no prefix. The same form then works without JavaScript (AC-02).

An unknown control kind behaves as `filter`.

### Defaults

The root carries the list's defaults, without the prefix:

```html
data-smart-listing-defaults="sort=created_at&direction=desc&per_page=25"
```

A parameter equal to its default is left out of the URL. `sort` and `direction` are left out only together. Page 1 is always a default. A filter with a default needs a non-empty value for "all", because empty values are never sent.

### Writing the fields

- `reset()` and `load(params)` set the fields from the new URL, because the server does not re-render them.
- After an error the fields keep what the user entered, and the next change tries again. The URL and rows show the last good state and `data-error` marks the difference. This is a deliberate exception to the invariant in section 4.

### URL key `none`

- The base is the last successful URL, kept in the list's memory.
- The first URL comes from `data-smart-listing-src`, or the current page without it.
- The parameter prefix is the list name.
- With the none adapter the core logs a warning: a full page load always changes the URL.

In M1 it is enough that `url.ts` takes the base as an argument. The rest comes with AC-11.

## Rejected

- `location` alone as the base: loses a change made during a load.
- Bare names with a prefix added by the core: works only with JavaScript.
- Page reset decided by the control clicked: wrong page while a debounce is pending.
- Reverting the fields after an error: deletes the text the user typed.
