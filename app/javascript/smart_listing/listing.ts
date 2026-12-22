import type { Adapter } from "./adapters/adapter"
import { markSorted, readFields } from "./controls"
import { type ListParams, paramName, requestUrl, sorting } from "./url"

type History = Parameters<Adapter["load"]>[1]["history"]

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
  const mark = (url: URL): void => markSorted(root, sorting(url, listParams(listing)))

  const load = (changes: Map<string, string[]>, history: History): void => {
    const url = requestUrl(new URL(location.href), changes, listParams(listing))
    void adapter.load(url, { history, signal: loads.signal }).then(() => {
      if (!loads.signal.aborted) mark(url)
    })
  }

  const submit = (event: Event): void => {
    const form = event.target
    if (event.defaultPrevented || !(form instanceof Element) || !form.matches("[data-smart-listing-controls]")) return
    if (form.closest("[data-smart-listing]") !== root) return

    event.preventDefault()
    load(readFields(root), "advance")
  }

  const click = (event: MouseEvent): void => {
    const control = clickedSortControl(event, root)
    if (!control) return

    event.preventDefault()
    const params = listParams(listing)
    const column = control.getAttribute("data-smart-listing-sort")!
    const current = sorting(new URL(location.href), params)
    const direction = current?.column === column && current.direction === "asc" ? "desc" : "asc"
    const changes = readFields(root)
      .set(paramName(params.key, "sort"), [column])
      .set(paramName(params.key, "direction"), [direction])
    load(changes, control.getAttribute("data-smart-listing-history") === "replace" ? "replace" : "advance")
  }

  mark(new URL(location.href))
  root.addEventListener("submit", submit)
  root.addEventListener("click", click)
  return () => {
    root.removeEventListener("submit", submit)
    root.removeEventListener("click", click)
    loads.abort()
  }
}

function clickedSortControl(event: MouseEvent, root: HTMLElement): Element | null {
  const { defaultPrevented, button, ctrlKey, metaKey, shiftKey, altKey, target } = event
  if (defaultPrevented || button !== 0 || ctrlKey || metaKey || shiftKey || altKey) return null

  const control = (target as Element).closest('[data-smart-listing-control="sort"][data-smart-listing-sort]')
  if (!control || control.closest("[data-smart-listing]") !== root) return null

  const linkTarget = control.getAttribute("target")
  return (linkTarget && linkTarget !== "_self") || control.hasAttribute("download") ? null : control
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
