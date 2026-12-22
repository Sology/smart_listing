export class Listing {
  readonly name: string
  readonly element: HTMLElement

  constructor(element: HTMLElement) {
    this.name = element.getAttribute("data-smart-listing") ?? ""
    this.element = element
  }

  // Looked up on each read: a load may replace the container. A nested list has its own.
  get results(): HTMLElement | null {
    for (const results of this.element.querySelectorAll<HTMLElement>("[data-smart-listing-results]")) {
      if (results.closest("[data-smart-listing]") === this.element) return results
    }
    return null
  }
}

export function dispatch(listing: Listing, type: string, detail: object): void {
  listing.element.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }))
}
