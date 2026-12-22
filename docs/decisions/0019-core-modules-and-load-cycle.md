# Core modules and the load cycle

Date: 2026-12-22 · Status: accepted (developer, SL-73, 2026-12-22) · Issue: SL-73

## Context

Section 2 names what the core owns, not how it is split. Section 5 leaves two ways to start a load: the core calls the adapter, or Turbo handles the link or form.

## Decision

### Modules

Sources in `app/javascript/smart_listing/`:

| File | Owns |
|---|---|
| `index.ts` | Public API, registration of the built-in adapters, start |
| `discovery.ts` | MutationObserver, the scan on `DOMContentLoaded` and `turbo:load`, binding and unbinding lists |
| `listing.ts` | One list: the listeners on its root, the load cycle, events, state attributes |
| `controls.ts` | Reading and writing controls; one table: control kind → history, debounce |
| `url.ts` | Pure functions: base URL + changes + defaults → request URL |
| `adapters/adapter.ts` | The `Adapter` type (decision 0020) |
| `adapters/registry.ts` | Adapter name → class |
| `adapters/none.ts` | The none adapter |
| `testing/fetch_adapter.ts` | The test adapter for AC-30, written only against the public contract; not published |

History policy has no module: it is a column in the `controls.ts` table plus the `data-smart-listing-history` override. List state has none either: section 4 forbids a second copy, so state is what `controls.ts` and `url.ts` read.

### One path for every load

The core handles every control itself. It listens on the root, calls `preventDefault()`, builds the URL and calls `adapter.load()`. Turbo skips a click or submit whose default is prevented (checked in Turbo 8.0.23). A click with a modifier key stays with the browser. Row forms (inline edit, add, remove) are not controls and stay with Turbo.

A load runs in this order:

1. Cancel a pending debounce and build the URL.
2. Dispatch `smart-listing:before-load`. If it is cancelled, stop; a load already in flight continues.
3. Abort the load in flight, then set `aria-busy` and `data-loading`.
4. Call `adapter.load()`.
5. Clear the busy attributes, then dispatch `smart-listing:load` or `smart-listing:error`.

`trigger` in `before-load` is a string: the control's `data-smart-listing-control` value (a custom one included), or `load`, `reload` or `reset` for a call from code.

### Start and binding

- The core starts on import. The entry file has a side effect, so `package.json` must list it in `sideEffects`; with `false` a bundler may drop a bare `import "smart_listing"`. SL-76 fixes this.
- A list whose adapter is not registered waits and binds when the adapter is registered, as with `customElements.define`. Until then it works as plain HTML. If the adapter is still missing at `DOMContentLoaded` or `turbo:load`, the core logs one `console.warn`.
- The observer looks only at added and removed nodes. A root moved within the DOM is not unbound.
- The list name and adapter are read once, at binding. Changing them on a live root is not supported.
- Nested lists: a control belongs to its nearest root.
- Two lists with one name: `console.warn`, and `SmartListing.get()` returns the first.
- A page restored from the browser's back/forward cache has its busy attributes cleared; otherwise the none adapter would leave the list loading forever.

### Constraint on the overlay

`smart_listing/stimulus` must not bundle a second copy of the core, which would have its own registry. The current build would do so if the overlay imported the core by a relative path.

## Rejected

- Links and forms handled by Turbo, the core calling the adapter only for search typing: two paths in every adapter, `before-load` (AC-29) done separately for each, and a link rendered earlier can carry old parameters of another list.
- Separate `history.ts` and `state.ts`: one table column, and a second home for state.
- An error for an unregistered adapter: the application's `registerAdapter()` always runs after the import that starts the core.
