// WHY: the test adapter for AC-30: not published, and it may import only the public entry
import type { Adapter, Listing } from "../index"

export class FetchAdapter implements Adapter {
  private listing: Listing | undefined

  connect(listing: Listing): void {
    this.listing = listing
  }

  disconnect(): void {
    this.listing = undefined
  }

  async load(url: URL, { history: mode, signal }: Parameters<Adapter["load"]>[1]): Promise<void> {
    const listing = this.listing
    if (!listing) throw new Error("smart_listing: the list is not connected")

    const response = await fetch(url, { signal })
    if (signal.aborted) return
    if (!response.ok) {
      throw Object.assign(new Error(`smart_listing: ${url} answered ${response.status}`), { status: response.status })
    }

    const html = await response.text()
    if (signal.aborted) return

    const loaded = resultsOf(new DOMParser().parseFromString(html, "text/html"), listing.name)
    const current = listing.results
    if (!loaded || !current) throw new Error(`smart_listing: no results container for "${listing.name}"`)

    current.replaceChildren(...loaded.childNodes)
    if (mode === "advance") window.history.pushState(null, "", url)
    else window.history.replaceState(null, "", url)
  }
}

function resultsOf(page: Document, name: string): Element | undefined {
  return Array.from(page.querySelectorAll("[data-smart-listing-results]")).find(
    (results) => results.closest("[data-smart-listing]")?.getAttribute("data-smart-listing") === name,
  )
}
