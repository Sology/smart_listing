import type { Adapter } from "./adapters/adapter"
import { readFields } from "./controls"
import { type ListParams, requestUrl } from "./url"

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
  const loads = new AbortController()

  const submit = (event: Event): void => {
    const form = event.target
    if (event.defaultPrevented || !(form instanceof Element) || !form.matches("[data-smart-listing-controls]")) return
    if (form.closest("[data-smart-listing]") !== root) return

    event.preventDefault()
    const url = requestUrl(new URL(location.href), readFields(root), listParams(listing))
    void adapter.load(url, { history: "advance", signal: loads.signal })
  }

  root.addEventListener("submit", submit)
  return () => {
    root.removeEventListener("submit", submit)
    loads.abort()
  }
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
