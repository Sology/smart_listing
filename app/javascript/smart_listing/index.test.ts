import { describe, expect, it } from "vitest"

// The list is in the document before the core is imported, as with a module script at the end of parsing.
document.body.innerHTML = `<div data-smart-listing="tickets" data-smart-listing-adapter="none"></div>`
const connected: string[] = []
document.addEventListener("smart-listing:connect", (event) => {
  connected.push((event as CustomEvent).detail.listing.name)
})

const { SmartListing, VERSION } = await import("./index")

describe("smart_listing core entry", () => {
  it("exports the package version", () => {
    expect(typeof VERSION).toBe("string")
    expect(VERSION.length).toBeGreaterThan(0)
  })

  it("binds a list already in the document on import", () => {
    expect(connected).toEqual(["tickets"])
    expect(SmartListing.get("tickets")?.element).toBe(document.body.firstElementChild)
  })
})
