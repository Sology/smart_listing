import type { Adapter } from "./adapters/adapter"
import { adapterFor, setRegistrationListener } from "./adapters/registry"
import { dispatch, listen, Listing } from "./listing"

const ROOT = "[data-smart-listing]"
const DEFAULT_ADAPTER = "frame"

const bound = new Map<HTMLElement, { listing: Listing; adapter: Adapter; unlisten: () => void }>()
const warnedAdapters = new Set<string>()
let started = false

export function start(): void {
  if (started) return
  started = true

  setRegistrationListener(scan)
  document.addEventListener("DOMContentLoaded", scanAndWarn)
  document.addEventListener("turbo:load", scanAndWarn)
  // WHY: Turbo replaces body on every visit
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
  if (mutations.some(({ removedNodes }) => elements(removedNodes).length > 0)) unbindDetached()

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
  if (!AdapterClass) return

  const listing = new Listing(root)
  if (get(listing.name)) {
    console.warn(`smart_listing: more than one list is named "${listing.name}"; get() returns the first`)
  }
  const adapter = new AdapterClass()
  const binding = { listing, adapter, unlisten: (): void => {} }
  bound.set(root, binding)
  adapter.connect(listing)
  binding.unlisten = listen(listing, adapter)
  dispatch(listing, "smart-listing:connect", { listing })
}

function unbindDetached(): void {
  for (const [root, { listing, adapter, unlisten }] of bound) {
    if (root.isConnected) continue
    bound.delete(root)
    unlisten()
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
