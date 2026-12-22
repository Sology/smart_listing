import { afterEach, describe, expect, it } from "vitest"

import { Listing } from "./listing"

function render(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLElement
}

afterEach(() => {
  document.body.innerHTML = ""
})

describe("Listing", () => {
  it("keeps the name and the root it was created with", () => {
    const root = render(`<div data-smart-listing="tickets"></div>`)
    const listing = new Listing(root)
    root.setAttribute("data-smart-listing", "users")

    expect(listing.name).toBe("tickets")
    expect(listing.element).toBe(root)
  })

  it("returns the current results container after it is replaced", () => {
    const root = render(`<div data-smart-listing="tickets"><div id="old" data-smart-listing-results></div></div>`)
    const listing = new Listing(root)
    expect(listing.results?.id).toBe("old")

    root.innerHTML = `<div id="new" data-smart-listing-results></div>`
    expect(listing.results?.id).toBe("new")

    root.innerHTML = ""
    expect(listing.results).toBeNull()
  })

  it("skips the results container of a nested list", () => {
    const root = render(`
      <div data-smart-listing="tickets">
        <div data-smart-listing="comments"><div id="inner" data-smart-listing-results></div></div>
        <div id="outer" data-smart-listing-results></div>
      </div>`)
    const listing = new Listing(root)
    expect(listing.results?.id).toBe("outer")

    root.querySelector("#outer")?.remove()
    expect(listing.results).toBeNull()
  })
})
