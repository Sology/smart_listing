import type { Adapter } from "./adapters/adapter"
import { controlPolicy, type Policy, readFields, writeFields } from "./controls"
import { type ListParams, paramName, requestUrl, resetUrl, stateValues } from "./url"

const LINK_PARAMS = new Map<string | null, string>([
  ["page", "page"],
  ["per-page", "per_page"],
])

interface Load {
  url: URL
  history: Policy["history"]
}

export class Listing {
  readonly name: string
  readonly element: HTMLElement

  constructor(element: HTMLElement) {
    this.name = element.getAttribute("data-smart-listing") ?? ""
    this.element = element
  }

  get results(): HTMLElement | null {
    for (const results of this.element.querySelectorAll<HTMLElement>("[data-smart-listing-results]")) {
      const owner = results.closest("[data-smart-listing]")
      if (owner === this.element) return results
    }
    return null
  }
}

export function listen(listing: Listing, adapter: Adapter): () => void {
  const root = listing.element
  const listeners = new AbortController()
  let lastLoad = new AbortController()
  let inFlight: Load | undefined
  let debounce: ReturnType<typeof setTimeout> | undefined

  const load = (history: Policy["history"], urlFrom: (base: URL) => URL): URL => {
    clearTimeout(debounce)
    const url = urlFrom(inFlight?.url ?? new URL(location.href))
    // WHY: an aborted advance load wrote no history entry, so the load that replaces it has to add it
    inFlight = { url, history: inFlight?.history === "advance" ? "advance" : history }
    lastLoad.abort()
    lastLoad = new AbortController()
    void callAdapter(inFlight, lastLoad.signal)
    return url
  }

  const callAdapter = async (current: Load, signal: AbortSignal): Promise<void> => {
    try {
      await adapter.load(current.url, { history: current.history, signal })
    } catch (error) {
      if (!signal.aborted) throw error
    } finally {
      if (inFlight === current) inFlight = undefined
    }
  }

  const loadFields = (history: Policy["history"], changes: [string, string[]][] = []): void => {
    load(history, (base) => requestUrl(base, new Map([...readFields(root), ...changes]), listParams(listing)))
  }

  const writeState = (url: URL): void => {
    writeFields(root, (name) => stateValues(url, name, listParams(listing)))
  }

  const own = (event: Event, selector: string): Element | null => {
    const element = event.target instanceof Element ? event.target.closest(selector) : null
    return element?.closest("[data-smart-listing]") === root ? element : null
  }

  const submit = (event: Event): void => {
    if (event.defaultPrevented || !own(event, "form[data-smart-listing-controls]")) return
    event.preventDefault()
    loadFields("advance")
  }

  const input = (event: Event): void => {
    const search = own(event, "[data-smart-listing-control='search'][name]")
    if (!search) return
    const policy = controlPolicy(search)
    clearTimeout(debounce)
    debounce = setTimeout(() => loadFields(policy.history), policy.debounce)
  }

  const change = (event: Event): void => {
    const control = own(event, "[data-smart-listing-control][name]")
    if (control && kindOf(control) !== "search") loadFields(controlPolicy(control).history)
  }

  const click = (event: MouseEvent): void => {
    const control = own(event, ":is(a[href], button)[data-smart-listing-control]")
    if (!control || isLeftToBrowser(event, control)) return

    const { history } = controlPolicy(control)
    const params = listParams(listing)
    const linkParam = LINK_PARAMS.get(kindOf(control))
    if (kindOf(control) === "reset") {
      event.preventDefault()
      writeState(load(history, (base) => resetUrl(base, readFields(root).keys(), params)))
    } else if (linkParam && control instanceof HTMLAnchorElement) {
      event.preventDefault()
      const name = paramName(params.key, linkParam)
      loadFields(history, [[name, stateValues(new URL(control.href), name, params)]])
    }
  }

  // WHY: on Back the browser restores the fields as the user left them, which no longer match the rows
  const pageshow = (event: PageTransitionEvent): void => {
    if (!event.persisted && !isBackOrForward()) return
    clearTimeout(debounce)
    inFlight = undefined
    writeState(new URL(location.href))
  }

  const { signal } = listeners
  root.addEventListener("submit", submit, { signal })
  root.addEventListener("input", input, { signal })
  root.addEventListener("change", change, { signal })
  root.addEventListener("click", click, { signal })
  window.addEventListener("pageshow", pageshow, { signal })
  return () => {
    listeners.abort()
    clearTimeout(debounce)
    lastLoad.abort()
  }
}

function kindOf(control: Element): string | null {
  return control.getAttribute("data-smart-listing-control")
}

function isLeftToBrowser(event: MouseEvent, control: Element): boolean {
  if (event.defaultPrevented || event.button !== 0) return true
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return true
  return control.hasAttribute("download") || !["_self", null, ""].includes(control.getAttribute("target"))
}

function isBackOrForward(): boolean {
  const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[]
  return navigation?.type === "back_forward"
}

function listParams({ name, element }: Listing): ListParams {
  const key = element.getAttribute("data-smart-listing-url-key")
  return {
    key: key === null || key === "none" ? name : key,
    defaults: new URLSearchParams(element.getAttribute("data-smart-listing-defaults") ?? ""),
  }
}

export function dispatch(listing: Listing, type: string, detail: object): void {
  listing.element.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }))
}
