import type { Adapter } from "./adapters/adapter"
import { adapterFor, onRegister } from "./adapters/registry"
import { dispatch, Listing } from "./listing"

const ROOT = "[data-smart-listing]"
const DEFAULT_ADAPTER = "frame"

// In binding order, so that `get()` finds the list bound first.
const bound = new Map<HTMLElement, { listing: Listing; adapter: Adapter }>()
const warnedAdapters = new Set<string>()
let started = false

export function start(): void {
  if (started) return
  started = true

  onRegister(scan)
  document.addEventListener("DOMContentLoaded", scanAndWarn)
  document.addEventListener("turbo:load", scanAndWarn)
  // Not `body`: Turbo replaces it on every visit.
  new MutationObserver(update).observe(document.documentElement, { childList: true, subtree: true })
  scan()
}

export function get(name: string): Listing | undefined {
  for (const { listing } of bound.values()) {
    if (listing.name === name && listing.element.isConnected) return listing
  }
  return undefined
}

function scan(): void {
  bindWithin(document)
}

function scanAndWarn(): void {
  scan()
  warnMissingAdapters()
}

function update(mutations: MutationRecord[]): void {
  // Unbind first: a list replaced by one of the same name is then not a duplicate.
  if (mutations.some(({ removedNodes }) => elements(removedNodes).length > 0)) unbindRemoved()

  for (const { addedNodes } of mutations) {
    for (const element of elements(addedNodes)) {
      if (element.matches(ROOT)) bind(element)
      bindWithin(element)
    }
  }
}

function elements(nodes: NodeList): HTMLElement[] {
  return Array.from(nodes).filter((node): node is HTMLElement => node instanceof Element)
}

function bindWithin(parent: ParentNode): void {
  for (const root of parent.querySelectorAll<HTMLElement>(ROOT)) bind(root)
}

function bind(root: HTMLElement): void {
  if (bound.has(root) || !root.isConnected) return
  const AdapterClass = adapterFor(adapterName(root))
  // The list waits: registering its adapter starts a scan.
  if (!AdapterClass) return

  const listing = new Listing(root)
  if (get(listing.name)) {
    console.warn(`smart_listing: more than one list is named "${listing.name}"; get() returns the first`)
  }
  const adapter = new AdapterClass()
  bound.set(root, { listing, adapter })
  adapter.connect(listing)
  dispatch(listing, "smart-listing:connect", { listing })
}

// A root moved within the document is connected again by now, and stays bound.
function unbindRemoved(): void {
  for (const [root, { listing, adapter }] of bound) {
    if (root.isConnected) continue
    bound.delete(root)
    adapter.disconnect()
    dispatch(listing, "smart-listing:disconnect", { listing })
  }
}

function warnMissingAdapters(): void {
  const waiting = new Map<string, string[]>()
  for (const root of document.querySelectorAll<HTMLElement>(ROOT)) {
    const adapter = adapterName(root)
    if (bound.has(root) || warnedAdapters.has(adapter)) continue
    waiting.set(adapter, [...(waiting.get(adapter) ?? []), root.getAttribute("data-smart-listing") ?? ""])
  }
  for (const [adapter, lists] of waiting) {
    warnedAdapters.add(adapter)
    console.warn(`smart_listing: adapter "${adapter}" is not registered; lists waiting for it: ${lists.join(", ")}`)
  }
}

function adapterName(root: HTMLElement): string {
  return root.getAttribute("data-smart-listing-adapter") ?? DEFAULT_ADAPTER
}
