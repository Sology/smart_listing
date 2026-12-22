# The public adapter contract

Date: 2026-12-22 · Status: accepted (developer, SL-73, 2026-12-22) · Issue: SL-73

## Context

AC-30 needs a contract that a custom adapter can be written against alone. The frame, stream and broadcast adapters (M2 to M5) build on the same one. Section 5 said only that `load()` resolves after the DOM is updated. In Turbo 8.0.23 the promise of an aborted frame request never settles.

## Decision

```ts
interface Adapter {
  connect(listing: Listing): void
  disconnect(): void
  load(url: URL, options: { history: "advance" | "replace"; signal: AbortSignal }): Promise<void>
}
```

`Adapter` is a TypeScript interface; an application's class extends nothing. `SmartListing.registerAdapter(name, AdapterClass)` takes a class, and each list gets its own instance from `new AdapterClass()`.

### What `load()` promises

- **Success:** resolves once the new content is in the DOM.
- **Failure:** rejects with an `Error`, with an optional numeric `status`. The DOM is unchanged.
- **Abort:** after `signal` aborts, the core ignores the outcome. The promise may stay pending.
- **History:** the adapter changes the URL only on a successful response, never at the start. A failed load then has nothing to undo (AC-34). Turbo already does this for frames.

The none adapter is the exception. It leaves the page with `location.assign` (advance) or `location.replace` (replace), so its promise need not settle.

### What the adapter sees

`connect()` receives the same public object that `SmartListing.get()` returns:

| Member | Meaning |
|---|---|
| `name` | List name |
| `element` | The root |
| `results` | The current results container, looked up on each read |
| `url` | URL of the current state |
| `load(params)` | Load with changed parameters |
| `reload()` | Load the current state again, history `replace` |
| `reset()` | Clear the list's parameters |

Reporting a stale list (M5) and loads that Turbo starts itself, such as a redirect after a row form (M2), are later additions that do not break existing adapters.

### Turbo

Turbo adapters read `window.Turbo` when they load, and reject with a clear error when it is missing. Turbo sets this global itself.

## Rejected

- `submit(form, options)`: nothing in M1 calls it, and Turbo handles row forms with the Turbo adapters. An optional method can be added later without breaking anyone; removing a published one cannot.
- `import "@hotwired/turbo"` in the built-in adapters: they share a file with the core, so it breaks apps without Turbo and importmap apps that pin only `@hotwired/turbo-rails`.
- A separate, narrower object for adapters: a second public type to document for no gain.
