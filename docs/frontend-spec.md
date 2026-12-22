# smart_listing 2.0 - frontend design

25 lis 2026

Technical specification of the JavaScript part, for the developer who will build it. Concept with API examples, not a full reference. Backend (Ruby side) is out of scope, except the server contract the frontend depends on.

## 1. Scope and goals

smart_listing 2.0 is split into a JavaScript package and a Rails gem; this document covers only the JavaScript package. It works with different kinds of responses from Rails, each handled by an adapter. The application picks an adapter per list; the markup and the application's own templates stay the same.

### Goals

- A list (search, filters, sorting, pagination, inline edit, add/remove rows, selection with bulk actions) works without application JavaScript.
- The URL always matches the list state. A copied link opens the same view. Back and forward work.
- Several independent lists on one page.
- Everything customizable: events, custom adapters, custom controls, loading states in CSS.
- Performance first: small core, no runtime dependencies, minimal DOM work.

### Non-goals

- No rails-ujs / js.erb adapter. rails-ujs was removed from Rails in 7.2 in favour of Turbo. Dropped, with no migration bridge.
- No reimplementation of Turbo. Turbo adapters delegate fetching, frame replacement and history to Turbo. They never call fetch or history.pushState on their own.
- No styling. The package ships no CSS; it exposes state through attributes.
- No JSON adapter in v1 (planned later).

## 2. Architecture

Binding (how a list in the DOM comes alive) and transport (how the server's answer arrives) are separate axes and stay separate: three layers, with adapters underneath the core.

The app talks only to the core (directly or through the optional Stimulus overlay); swapping an adapter never touches the layers above it.

| Layer | Owns | Does not own |
|---|---|---|
| Core | Finding lists, reading controls, list state, building the request URL, history policy, debounce, selection, events, adapter registry | Network, DOM replacement |
| Adapter | Turning "load this URL with this history mode" into a real request and applying the response | State, URL composition, controls |
| Stimulus overlay | A `SmartListingController` base class wrapping one core list, for apps that extend behaviour by subclassing | Any logic not available from the core |

**Binding.** The core discovers lists by itself, the way Turbo finds `<turbo-frame>` elements: a MutationObserver plus a scan on `turbo:load` / `DOMContentLoaded`. An app without Stimulus works after a single import. The overlay is a separate entry point; an app that does not import it pays nothing for it.

```js
// app JS - this is all a typical app needs
import "smart_listing"

// optional: extend by subclassing
import { SmartListingController } from "smart_listing/stimulus"

export default class extends SmartListingController {
  loaded(event) {
    this.element.scrollIntoView({ block: "start" })
  }
}
```

## 3. HTML skeleton

One skeleton for every adapter. The gem's Ruby helper renders it from the adapter option; the application's row and control templates never change when the adapter changes.

```html
<div data-smart-listing="tickets"            <!-- root; value = list name -->
     data-smart-listing-adapter="frame"
     data-smart-listing-url-key="tickets"    <!-- URL parameter prefix -->
     data-smart-listing-defaults="sort=created_at&direction=desc&per_page=25">

  <!-- controls: OUTSIDE the results container, never replaced -->
  <form data-smart-listing-controls>
    <input type="search" name="tickets[q]" data-smart-listing-control="search">
    <select name="tickets[status]" data-smart-listing-control="filter">...</select>
  </form>

  <!-- results container: the only adapter-specific element -->
  <turbo-frame id="tickets_results" data-smart-listing-results>
    <table>
      <tr id="ticket_42" data-smart-listing-row="42">...</tr>
    </table>
    <nav data-smart-listing-pagination>
      <a href="?tickets[page]=2" data-smart-listing-control="page">2</a>
    </nav>
  </turbo-frame>
</div>
```

**Why controls sit outside the results container:** they are not replaced on reload, so focus and typed text in the search field survive every load. Example: Ania types "fak", results reload three times, the cursor stays in the field. This holds for every adapter and does not depend on morphing.

| Adapter | Results container | Controls | Extra element |
|---|---|---|---|
| none | plain div | plain links, form GET, full page load | - |
| frame | `<turbo-frame>` | form has `data-turbo-frame` | - |
| stream | `<turbo-frame>` | form has `data-turbo-frame`; row operations answer with Turbo Streams (decision 0001) | - |
| broadcast | as frame or stream | as frame or stream | `<turbo-cable-stream-source>` (Server-Sent Events later, decision 0003) inside the root |

## 4. State, URL and history

**Invariant:** the URL always matches the list state. Opening a copied link renders the same view; back and forward restore earlier views. Every feature is checked against this rule.

### State model

- List state = the values of its controls: search text, filters, sort, page, per-page.
- The core reads state from controls and from the current URL; it keeps no second copy that could drift. While a load is in flight, its URL stands in for the current one (decision 0021).
- Selection is not part of the URL state (see section 7).

### URL keys, configurable per list

| `data-smart-listing-url-key` | Effect | Example URL |
|---|---|---|
| `tickets` (default: list name) | Parameters namespaced by prefix | `?tickets[page]=2&tickets[q]=fak` |
| `""` (empty) | No prefix; for a single main list on a page | `?page=2&q=fak` |
| `none` | List does not write to the URL (embedded widget). Breaks the invariant on purpose; must be explicit; the list may load from another path (decision 0010), given in `data-smart-listing-src` (decision 0021). | - |

**Several lists on one page.** Turbo records the URL of the frame request in history, so the request for one list must carry the current parameters of every other list. Example: Bartek has users sorted by name (`users[sort]=name`) and moves to page 2 of tickets; the request is `?users[sort]=name&tickets[page]=2`, and after "back" users are still sorted by name. Rule: the request URL = current location parameters, with this list's namespace replaced.

### History policy, per control

| Control | Default | Why |
|---|---|---|
| search (typing) | replace | Otherwise "back" undoes one letter at a time |
| filter, sort, page, per-page | advance | "Back" undoes the last decision |

Override per control with `data-smart-listing-history="advance|replace"`.

## 5. Adapters

An adapter owns transport only: it turns "load this URL with this history mode" into a request and applies the response. It never builds URLs and never reads controls.

```js
class Adapter {
  /** Called once when a list is bound, with the object SmartListing.get() returns. Open connections here. */
  connect(listing) {}

  /** Called when the list leaves the DOM. Close connections, abort requests. */
  disconnect() {}

  /**
   * Load the list for `url`.
   * @param {URL} url  fully built by the core
   * @param {{ history: "advance" | "replace", signal: AbortSignal }} options
   * @returns {Promise<void>}  resolves after the DOM is updated; rejects with an
   *   Error (optional `status`) and leaves the DOM unchanged; ignored after abort
   */
  load(url, options) {}
}

SmartListing.registerAdapter("my-adapter", MyAdapter)
```

The adapter changes the URL only on a successful response. The full contract is decision 0020. It has no `submit()` for row forms: Turbo handles them, and the method can be added if a later milestone needs it.

| Adapter | Response from Rails | How it works | Status |
|---|---|---|---|
| none | Full HTML page | Plain links and form GET. Baseline: every list must work with it; allows system tests without a browser. | v1 |
| frame | HTML with a matching `<turbo-frame>` | Calls `Turbo.visit(url, { frame, action })` for every load (decisions 0007 and 0019). Turbo fetches, aborts the previous request, replaces the frame, writes history. | v1, default |
| stream | HTML with a matching `<turbo-frame>` for list loads; `text/vnd.turbo-stream.html` for row operations | List loads go through the frame, as with frame: Turbo fetches, replaces the frame, writes history (decision 0001). Row operations (inline edit, add, remove) and the counter answer with Turbo Streams. | v1 |
| broadcast | Turbo Streams over Action Cable (Server-Sent Events later, decision 0003) | Live list when another user changes a record. | v1 |
| json | JSON | For apps that render on their own side (React, Vue). Risk of scope growth. | later |

### Frame adapter details

- **Turbo does:** fetch, abort of the previous request, frame replacement, `aria-busy` / `busy` on the frame, history entry from the `action` given to `Turbo.visit`.
- **The adapter does:** turn Turbo events (`turbo:frame-load`, `turbo:fetch-request-error`, `turbo:frame-missing`) into the outcome of `load()` (decision 0020), and add the `X-Smart-Listing` header in `turbo:before-fetch-request`.
- **The core does:** build the URL, debounce search, dispatch `smart-listing:*` events from the outcome of `load()`, rebind after `turbo:load`.
- **Back and forward:** Turbo restores the whole page from the URL and the server renders it from parameters, so the invariant holds with no extra JavaScript. The core exempts a page from Turbo's snapshot cache when it has a list with a URL key; documented in the package README, and it can be turned off (decision 0014).
- The core handles every control itself and passes the history mode to the adapter, so links and search typing take the same path: `Turbo.visit(url, { frame, action })` (decisions 0007 and 0019).

**Broadcast: the filter mismatch problem.** Ania filters tickets by "status: open". Bartek closes ticket 42. A plain broadcast replaces row 42 in Ania's list with a closed ticket that no longer matches her filter. Proposed: the broadcast never inserts or replaces rows directly. It sends a "list changed" signal, and the adapter reloads the results with Ania's current parameters (reload mode) or marks the list stale with an attribute so the app can show "new changes, refresh" (stale mode). Morphing (`refresh="morph"`, Turbo 8) earns its place here: the reload keeps expanded rows and scroll position.

**Correction to an earlier assumption:** morphing on a frame applies on a page refresh (for example `turbo_stream.refresh`), not on ordinary frame navigation. Focus in the search field is preserved by the "controls outside the results" layout, not by morphing.

## 6. Controls

A control is any element with `data-smart-listing-control`. Custom controls need no JavaScript: any element with the attribute and a `name` becomes part of the state. The `name` is the exact URL parameter, prefix included (decision 0021). The value of an element that is not a native field is its `value` property when that is a string or an array of strings, else its `value` attribute; with neither, or with a `disabled` attribute, it is left out. Links and buttons give no value.

| Control | Attribute value | Behaviour |
|---|---|---|
| Search | `search` | Debounced (default 300 ms, `data-smart-listing-debounce`), resets page to 1, history replace |
| Filter | `filter` | Any input, select, checkbox group or radio; resets page to 1 |
| Sort | `sort` | Link or button with `data-smart-listing-sort="column"`; toggles direction; the core sets `aria-sort` on the control's column header (`th` or `role="columnheader"`), from the URL or the defaults |
| Page | `page` | Link; works as a plain link with the none adapter |
| Per page | `per-page` | Select or links; resets page to 1 |
| Reset | `reset` | Clears the list's namespace from the URL |

## 7. Selection and bulk actions

Selection survives page, sort and filter changes; the core keeps selected row ids per list and exposes the count.

- **Selection is not written to the URL.** A shared link should show the same view, not someone else's half-done bulk operation. (Decision 0009.)
- **Scope:** in memory, tied to the list root. Controls and the root sit outside the results container, so frame and stream reloads keep it. A full page load clears it. The server always renders row checkboxes unchecked, and after every reload the core restores `checked` from the selection (decision 0013).
- **"Select all matching" is a mode, not a list of ids:** the bulk action sends the current filter parameters instead of ids. Example: Ania filters 12 000 open tickets and closes them all; the request carries `status=open`, not 12 000 ids. Changing the filter leaves this mode.

```html
<input type="checkbox" data-smart-listing-select="42">          <!-- in a row -->
<input type="checkbox" data-smart-listing-select-page>          <!-- this page -->
<button data-smart-listing-select-all-matching>Select all 12 000</button>

<form action="/tickets/bulk_close" method="post" data-smart-listing-bulk>
  <button>Close selected</button>   <!-- core injects ids or filter params -->
</form>

<!-- root exposes: data-selected-count="37" data-select-mode="ids|matching" -->
```

## 8. Inline edit, add, remove

- **Inline edit.** Frame adapter: each row can be its own `<turbo-frame>`; "edit" loads the form into it, "save" returns the row. Stream adapter: the response replaces the row by id.
- **Add.** With the stream adapter the server gives one of three answers (decision 0002): `prepend` or `append` of the row (and the counter) when it fits at the start or end of the current page; `smart_listing_changed` on `tickets_results`, which reloads the results, when it belongs elsewhere; only the counter update when it does not match the filter. With the frame adapter the default is to reload the results container with current state, so the new row lands where sort and filter put it.
- **Remove.** Stream remove by row id; the core drops the id from the selection and updates counts.
- **Empty page after removing its last row:** the core loads the previous page (history replace).

## 9. Extension points

Events are dispatched on the list root and bubble; naming follows Turbo.

| Event | When | Cancelable | detail |
|---|---|---|---|
| `smart-listing:connect` | List bound | no | `{ listing }` |
| `smart-listing:before-load` | Before a request | yes | `{ url, history, trigger }`; URL can be changed; `trigger` is the control's attribute value, or `load`, `reload`, `reset` (decision 0019) |
| `smart-listing:load` | DOM updated | no | `{ url }` |
| `smart-listing:error` | Server error, timeout, network | no | `{ url, status, error }` |
| `smart-listing:selection-change` | Selection changed | no | `{ ids, count, mode }` |
| `smart-listing:before-bulk` | Before a bulk action submits | yes | `{ ids, mode, params }`, e.g. a confirm dialog |
| `smart-listing:stale` | Broadcast reported a change (stale mode) | no | `{ }` |
| `smart-listing:disconnect` | List removed | no | `{ listing }` |

Other extension points:

- Custom adapters through `SmartListing.registerAdapter()` and the contract in section 5.
- Custom controls through data attributes, no JavaScript.
- Loading and state in CSS through attributes on the root (section 10).
- Programmatic API: `SmartListing.get("tickets")` returns the listing; `listing.load({ page: 3 })`, `listing.reload()`, `listing.reset()`, `listing.selection`.
- Stimulus subclassing: lifecycle methods on `SmartListingController` mirror the events (`beforeLoad`, `loaded`, `failed`, `selectionChanged`).

## 10. Loading and errors

On error the list keeps its previous content, the URL returns to the last successful state, `smart-listing:error` fires and the application shows the message; the package renders no error UI. The controls keep what the user entered, so the next change tries again; this is a deliberate exception to the invariant in section 4 (decision 0021).

| Attribute on root | Meaning |
|---|---|
| `aria-busy="true"`, `data-loading` | Request in flight |
| `data-error` | Last request failed; cleared on the next successful load |
| `data-stale` | Broadcast reported changes not yet loaded |
| `data-selected-count`, `data-select-mode` | Selection state |

## 11. Performance requirements

- Core has no runtime dependencies. Turbo is a peer dependency, needed only by Turbo adapters; Stimulus is a peer dependency of the overlay only.
- Small bundle: a size budget for the core (at most 5 kB minified and gzipped, enforced in CI from M1, decision 0012).
- Event delegation: one set of listeners per list root, not per control or row. A list of 500 rows must not add 500 listeners.
- One request at a time per list; a new one aborts the previous (Turbo does this for frames; other adapters through AbortSignal).
- No layout reads inside write loops; no polling.
- Lazy binding: lists are bound when they appear in the DOM, not by scanning on every mutation.

## 12. Language and distribution

- **Language:** TypeScript, published as ESM with `.d.ts` (decision 0016). TypeScript has no effect on runtime performance. The published type definitions give application developers and coding agents types.
- **Distribution:** npm package plus a prebuilt file shipped in the gem for importmap, the way `@hotwired/turbo-rails` does it.
- **Entry points:** `smart_listing` (core + built-in adapters), `smart_listing/stimulus` (overlay).

## 13. Server contract

This is the boundary between the two halves of the gem: what the frontend sends to Rails and what it expects back. Any backend (the stub in the demo app now, the gem's Ruby side later) must satisfy it. In the examples the list name and URL key is `tickets` and the results container id is `tickets_results`.

### Requests

| Item | Contract |
|---|---|
| Method and path | List loads are GET to the current page path. It must stay the page path, unless the list has `data-smart-listing-url-key="none"` (decision 0010), because the frame adapter writes the request URL to history. |
| Reserved parameters | `tickets[q]` search, `tickets[page]` (1-based), `tickets[per_page]`, `tickets[sort]` column name, `tickets[direction]` asc or desc. Single-column sort in v1. |
| Filters | Any other name under the namespace, the control's exact `name`: `tickets[status]=open`, `tickets[tags][]=a&tickets[tags][]=b`. |
| Empty values | Never sent, never written to the URL. Defaults (page 1, default sort) are omitted too, so the default view has a clean URL. The server gives the defaults on the root, without the prefix: `data-smart-listing-defaults="sort=created_at&direction=desc&per_page=25"`; `sort` and `direction` are omitted only together (decision 0021). |
| Other lists | Their parameters are sent unchanged (section 4). The server ignores namespaces it is not rendering. |
| Headers | Frame loads and stream-adapter list loads carry `Turbo-Frame: tickets_results` (added by Turbo). `Accept: text/vnd.turbo-stream.html, text/html` is sent only on row operations with the stream adapter (decision 0001). Every request made by the package (not plain links) carries `X-Smart-Listing: tickets`; the backend uses it to render only that list (decision 0008). |
| Non-GET requests | Row operations and bulk actions are ordinary Rails form submissions with the CSRF token; Turbo adds it for forms. |

### Responses per adapter

| Adapter | Status | Body |
|---|---|---|
| none | 200 | Full HTML page with the skeleton; controls pre-filled from the parameters. |
| frame | 200 | HTML containing `<turbo-frame id="tickets_results">`. A full page is valid; a minimal layout for frame requests is recommended for speed. |
| stream | 200 | List load: as frame, HTML containing `<turbo-frame id="tickets_results">`. Row operations, as `text/vnd.turbo-stream.html`: `replace` and `remove` on row ids; add per decision 0002: `prepend`/`append`, or `smart_listing_changed` on `tickets_results` (reload), or only the counter. Optional `update` on `tickets_count`. |

**Results metadata.** The results container carries the facts the frontend cannot compute itself, used by "select all 12 000" (section 7) and the empty-page fallback (section 8). A page beyond the last returns 200 with no rows and the real `pages` value; the frontend then loads the last page.

```html
<turbo-frame id="tickets_results"
  data-smart-listing-results
  data-smart-listing-total="12000"   <!-- rows matching the current filters -->
  data-smart-listing-page="3"
  data-smart-listing-pages="240">
```

**Rows.** Each row element has a unique DOM id (for example `ticket_42`, the Rails `dom_id`) for stream targets, and `data-smart-listing-row="42"`, the record id used for selection.

### Errors

| Case | Server answers | Frontend does |
|---|---|---|
| Row form invalid (inline edit, add) | 422 with the re-rendered form (Turbo convention) | Shows the form; not a list error |
| Any other 4xx or 5xx | Any body | Error state (section 10) |
| Frame response without the matching frame | - | Error state (from `turbo:frame-missing`), no full-page fallback |

### Bulk actions

| Mode | Request body |
|---|---|
| Selected ids | `tickets[ids][]=1&tickets[ids][]=7` |
| All matching | `tickets[select]=matching` plus the current search and filters (no page, per-page or sort) |

Response: a redirect (303) back to the page with the current list state, or a stream response. After success the frontend clears the selection.

### Broadcast

- The root contains the stream source element rendered by turbo-rails (`turbo_stream_from`).
- "List changed" signal: a custom Turbo Stream action registered by the package, `<turbo-stream action="smart_listing_changed" target="tickets_results">`, with an empty template.
- A `smart_listing_changed` in a stream response to a row operation always reloads; stale mode is broadcast-only.
- On the signal the frontend reloads with its own parameters (reload mode) or sets `data-stale` (stale mode). It never inserts broadcast rows into a filtered list.

## 14. Development without the backend

The frontend does not wait for the gem's Ruby side: it is built against a stub that satisfies the contract in section 13.

### The stub

- Lives in the demo app (already a deliverable): a hand-written controller that plays the backend.
- Rows come from fixtures in memory or SQLite (a few hundred rows, enough for paging and the 500-row checks). Filtering, sorting and paging are plain Ruby on that data.
- Responses are rendered by hand to match section 13, for every adapter.
- Real Rails, Turbo, turbo-rails and Action Cable. Only the gem's Ruby side is missing.
- The stub logs every request and answers 400 to parameters outside the contract, bad values of the reserved parameters included, so wrong requests fail loudly instead of passing by accident. Empty and default values are rejected only with `X-Smart-Listing`, because the form without JavaScript sends them.

### Order of work

1. Contract (section 13): refine it, review it with the project owner.
2. Demo app with two lists (tickets and users) and the stub controller.
3. Core and the none adapter. Proves the URL invariant with no JavaScript tricks.
4. frame adapter, including spike 1 (resolved: decision 0007).
5. stream adapter: inline edit, add and remove rows.
6. Selection and bulk actions.
7. broadcast adapter, including spike 2 (resolved without a measurement: decision 0004).
8. When the backend exists: replace the stub with the gem in the demo app and re-run every acceptance criterion — outside the current milestones (decision 0006). The demo app becomes the integration test.

### Rejected

- A fake server outside Rails (Node, plain Rack). Quicker to start, but drifts from real turbo-rails behaviour (minimal layout for frame requests, CSRF, response formats). Tests pass, real applications break.
- Mocking fetch only. Fine for core unit tests; useless for the Turbo adapters, which need real HTTP and real Turbo.

**Main risk: contract drift.** The stub and the future backend quietly answer differently. Mitigation: the contract is written down here, the stub enforces it, and the backend developer runs the same demo app against the real gem.

## 15. Open questions and spikes

- **JSON adapter:** contract for client-side rendering, after v1.

### Resolved in M0

- Spike 1, history for programmatic frame loads: [0007](decisions/0007-spike-1-turbo-visit.md)
- Spike 2, broadcast reload vs stale mode: [0004](decisions/0004-broadcast-throttle.md)
- Selection in the URL: [0009](decisions/0009-selection-not-in-url.md)
- Size budget for the core: [0012](decisions/0012-size-budget.md)
- Turbo version floor: [0011](decisions/0011-turbo-version-floor.md)
- Lists loaded from another path: [0010](decisions/0010-lists-from-another-path.md)
- X-Smart-Listing header: [0008](decisions/0008-x-smart-listing-header.md)
- Server-Sent Events: [0003](decisions/0003-sse-later.md)

### Outside the current milestones

Each is estimated separately if it is needed:

- Verification of all criteria on the real gem (section 14, step 8): [0006](decisions/0006-backend-step-8.md)
- The stream adapter's history-API alternative (Turbo's internal history API): [0001](decisions/0001-stream-adapter-list-loads-through-frame.md)
- A row position computed by the server: [0002](decisions/0002-stream-adapter-add-row.md)
- Server-Sent Events: [0003](decisions/0003-sse-later.md)
- A reload vs stale measurement under load: [0004](decisions/0004-broadcast-throttle.md)
- Turbo 7.x support: [0011](decisions/0011-turbo-version-floor.md)
- The JSON adapter, after v1

## 16. Acceptance criteria

The deliverable is accepted when all 46 criteria below are met; each is a single observable fact, checkable in a browser or in CI.

### How to report at handover

- The developer verifies the criteria and reports them in the pull request as a table: ID, result, evidence.
- Result is pass, fail or n/a (with a reason). A fail is allowed only with a written plan.
- Evidence is concrete: a test name, a measured number, a short screen recording or a commit. "Works" is not evidence.
- The project owner spot-checks a sample. A criterion reported as pass that fails sends the whole table back for re-verification.
- A reference demo app (one page with two lists, tickets and users, with every control) is where most criteria are checked. It is part of the deliverable.

```
| ID    | Result | Evidence                                           |
|-------|--------|----------------------------------------------------|
| AC-07 | pass   | test/system/history_test.rb "typing adds no entry" |
| AC-36 | pass   | core 3.9 kB min+gzip (esbuild)                     |
| AC-15 | n/a    | none adapter: every reload is a full page load (decision 0015) |
```

| ID | Area | Criterion |
|---|---|---|
| AC-01 | Binding | A page with one list works after a single `import "smart_listing"` and no other application JavaScript. |
| AC-02 | Binding | With JavaScript disabled, every control (search, filter, sort, page, per-page, reset) produces the correct page through plain links and form GET. |
| AC-03 | Binding | The same skeleton works with every adapter; switching adapter changes only the adapter attribute, the results container element and the attributes listed in section 3. |
| AC-04 | Binding | A list inserted into the page later (by a Turbo Stream or in a modal) binds without any call from the application. |
| AC-05 | Binding | A removed list fires `smart-listing:disconnect` and leaves no listeners, timers or open connections behind. (reading: decision 0015) |
| AC-06 | URL | After any sequence of control changes, opening the current URL in a new tab shows the same rows and control values. |
| AC-07 | URL | Typing five characters in search adds zero history entries. |
| AC-08 | URL | A filter, sort, page or per-page change adds exactly one history entry; "back" restores the previous rows and control values. |
| AC-09 | URL | `data-smart-listing-history` overrides the default on a single control in both directions. |
| AC-10 | URL | Two lists: changing list A keeps list B's parameters in the URL; back and forward restore both. |
| AC-11 | URL | `data-smart-listing-url-key` behaves as specified for a prefix, the empty value and `none`. |
| AC-12 | URL | A search, filter or per-page change resets the page to 1. |
| AC-13 | Controls | Typing five characters within the debounce window sends exactly one request. |
| AC-14 | Controls | A slow request overtaken by a newer one is aborted; only the newer response reaches the DOM. |
| AC-15 | Controls | Focus, caret position and typed text in the search field survive every reload, with every adapter. (reading: decision 0015) |
| AC-16 | Controls | A sort control toggles direction and sets `aria-sort` on the sorted column. |
| AC-17 | Controls | An unknown element with `data-smart-listing-control` and a name becomes part of the list state with no JavaScript. |
| AC-18 | Selection | Rows selected on page 1 stay selected after paging, sorting and filtering; `data-selected-count` is correct at each step. |
| AC-19 | Selection | Selection never appears in the URL. |
| AC-20 | Selection | "Select all matching" sends the current filter parameters and no ids; changing a filter leaves this mode. |
| AC-21 | Selection | Cancelling `smart-listing:before-bulk` prevents the bulk request. |
| AC-22 | Selection | Removing a selected row drops its id from the selection and updates the count. |
| AC-23 | Rows | Inline edit works with the frame and stream adapters; other rows, controls and selection are untouched. |
| AC-24 | Rows | With the stream adapter, an added row that fits at the start or end of the current page is prepended or appended; one that belongs elsewhere makes the results reload, which places it where the current sort and filter put it; one that does not match the filter changes only the counter. With the frame adapter the added row appears where the current sort and filter place it. |
| AC-25 | Rows | Removing the last row on page N (N > 1) loads page N-1 and replaces the history entry. |
| AC-26 | Broadcast | Session B changes a record so it no longer matches session A's filter; A never shows the non-matching row, and reloads (reload mode) or gets `data-stale` and `smart-listing:stale` (stale mode). |
| AC-27 | Broadcast | Under a burst of changes (for example 50 in 5 seconds) session A sends at most 1 reload per 2 seconds, and one final reload after the burst, so its rows end matching the server (decision 0004). |
| AC-28 | Events | Every event in section 9 fires at the documented moment with the documented detail; cancelable events cancel. |
| AC-29 | Events | A URL changed in `smart-listing:before-load` is the URL actually requested. |
| AC-30 | Events | A custom adapter written only against the public contract (a test adapter in the repository) can be registered and used. |
| AC-31 | Events | A `SmartListingController` subclass receives its lifecycle calls; the core works in an app with no Stimulus installed. |
| AC-32 | Events | The programmatic API (`SmartListing.get`, `load`, `reset`, `selection`) works as documented. |
| AC-33 | Errors | `aria-busy` and `data-loading` are present while a request is in flight and absent after it ends, on success or failure. |
| AC-34 | Errors | On HTTP 500, timeout and offline: rows unchanged, URL back to the last good state, `data-error` set, `smart-listing:error` fired; the next success clears `data-error`. |
| AC-35 | Turbo | The frame, stream and broadcast adapters make no direct `fetch`, `history.pushState` or `history.replaceState` calls (code search plus a runtime spy). (reading: decision 0015) |
| AC-36 | Performance | Core size (minified, gzipped) is reported in the pull request and is within the agreed budget. |
| AC-37 | Performance | The package adds the same number of event listeners for a 10-row and a 500-row list. |
| AC-38 | Distribution | `package.json` has no runtime dependencies; Turbo and Stimulus are peer dependencies. |
| AC-39 | Distribution | Works through importmap from the file shipped in the gem and through npm with a bundler (for example esbuild). |
| AC-40 | Distribution | Type definitions are published; an editor resolves types for `SmartListing`, the adapter contract and event detail. |
| AC-41 | Docs | The outcome of spikes 1 and 2 is written down: chosen approach, rejected options, why. |
| AC-42 | Docs | Every attribute, event and API method used by the demo app is documented in the package README. |
| AC-43 | Contract | Every request the package sends, with every adapter, matches section 13; the stub's log from a full demo run shows no rejected request. |
| AC-44 | Contract | The stub rejects a request with a parameter outside the contract (tested once on purpose). |
| AC-45 | Contract | The stub uses no code from the gem's Ruby side and is documented as the reference implementation of the contract. |
| AC-46 | Contract | Any contract change made during development is written into section 13 in the same pull request. |

The numbers AC-27 and AC-36 need are set: decision 0004 (throttle) and decision 0012 (5 kB budget).

## 17. Decision log

| No. | Decision | File |
|---|---|---|
| 0001 | Stream adapter: list loads go through the frame | [0001-stream-adapter-list-loads-through-frame.md](decisions/0001-stream-adapter-list-loads-through-frame.md) |
| 0002 | Stream adapter: adding a row | [0002-stream-adapter-add-row.md](decisions/0002-stream-adapter-add-row.md) |
| 0003 | Server-Sent Events come later | [0003-sse-later.md](decisions/0003-sse-later.md) |
| 0004 | Broadcast: reload by default, stale as an option, throttled | [0004-broadcast-throttle.md](decisions/0004-broadcast-throttle.md) |
| 0005 | The importmap file | [0005-importmap-file.md](decisions/0005-importmap-file.md) |
| 0006 | The backend and step 8 | [0006-backend-step-8.md](decisions/0006-backend-step-8.md) |
| 0007 | Spike 1: history for programmatic frame loads | [0007-spike-1-turbo-visit.md](decisions/0007-spike-1-turbo-visit.md) |
| 0008 | The X-Smart-Listing header | [0008-x-smart-listing-header.md](decisions/0008-x-smart-listing-header.md) |
| 0009 | Selection is not in the URL | [0009-selection-not-in-url.md](decisions/0009-selection-not-in-url.md) |
| 0010 | Lists loaded from another path | [0010-lists-from-another-path.md](decisions/0010-lists-from-another-path.md) |
| 0011 | Turbo version floor | [0011-turbo-version-floor.md](decisions/0011-turbo-version-floor.md) |
| 0012 | Size budget for the core | [0012-size-budget.md](decisions/0012-size-budget.md) |
| 0013 | Selection checkboxes after a reload | [0013-selection-checkboxes.md](decisions/0013-selection-checkboxes.md) |
| 0014 | No Turbo snapshot cache on a page with a list | [0014-no-turbo-snapshot-cache.md](decisions/0014-no-turbo-snapshot-cache.md) |
| 0015 | How three criteria are read | [0015-reading-of-three-criteria.md](decisions/0015-reading-of-three-criteria.md) |
| 0016 | Environment | [0016-environment.md](decisions/0016-environment.md) |
| 0017 | Repo layout: gem, JS package and demo app in one repo | [0017-repo-layout.md](decisions/0017-repo-layout.md) |
| 0018 | Evidence tools for the M1 acceptance criteria | [0018-evidence-tools.md](decisions/0018-evidence-tools.md) |
| 0019 | Core modules and the load cycle | [0019-core-modules-and-load-cycle.md](decisions/0019-core-modules-and-load-cycle.md) |
| 0020 | The public adapter contract | [0020-adapter-contract.md](decisions/0020-adapter-contract.md) |
| 0021 | List state and the request URL | [0021-list-state-and-request-url.md](decisions/0021-list-state-and-request-url.md) |

### Before M0

| Date | Decision | Rejected |
|---|---|---|
| 2026-11-25 | Server contract is part of the frontend spec; frontend built against a stub controller in the demo app, then re-verified against the real backend | Fake server outside Rails; mocking fetch only; waiting for the backend |
| 2026-11-18 | Deliverables verified by numbered acceptance criteria, self-reported by the developer in the pull request, spot-checked by the owner | Automated conformance suite written up front; verification by an agent |
| 2026-11-17 | TypeScript vs JSDoc left to the developer | - |
| 2026-11-17 | Errors: event + attribute, UI in the app | Built-in message |
| 2026-11-17 | Selection survives page changes; "select all matching" sends filters | Current page only |
| 2026-11-17 | v1 controls: search, filters, sort, pagination, per-page, inline edit, add/remove rows, selection with bulk actions | - |
| 2026-11-17 | History configurable per control; default typing = replace, rest = advance | Everything advance; everything replace |
| 2026-11-17 | URL key configurable per list; URL always matches state | Only the main list in the URL |
| 2026-11-17 | Vanilla core + optional Stimulus overlay | Binding per adapter; vanilla only |
| 2026-11-16 | One HTML skeleton for all adapters | Adapter-specific markup |
| 2026-11-16 | Turbo adapters delegate to Turbo | Own fetch and history handling |
| 2026-11-16 | No rails-ujs adapter | UJS as a migration bridge |
| 2026-11-16 | Adapters = kinds of Rails responses | Non-Rails backends (a second product) |
| 2026-11-16 | Name: smart_listing 2.0 | New name |

Sources: Rails 7.2 release notes (removal of `@rails/ujs` in favour of Turbo).
