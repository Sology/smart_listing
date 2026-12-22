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

export function dispatch(listing: Listing, type: string, detail: object): void {
  listing.element.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }))
}
