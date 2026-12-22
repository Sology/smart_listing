import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { type Adapter, type Listing, SmartListing } from "./index"

// The core stays imported for the whole file, so each test takes an adapter name of its own.
let adapterCount = 0
let adapterName: string
let calls: string[]
let events: string[]
let warn: ReturnType<typeof vi.spyOn>

function register(name = adapterName) {
  SmartListing.registerAdapter(
    name,
    class implements Adapter {
      private name = ""

      connect(listing: Listing) {
        this.name = listing.name
        calls.push(`connect ${this.name}`)
      }

      disconnect() {
        calls.push(`disconnect ${this.name}`)
      }

      load() {
        return Promise.resolve()
      }
    },
  )
}

// A detached root's events do not reach the document, so `disconnect` is recorded on the root itself.
function list(name: string, adapter: string | null = adapterName): HTMLElement {
  const root = document.createElement("div")
  root.setAttribute("data-smart-listing", name)
  if (adapter !== null) root.setAttribute("data-smart-listing-adapter", adapter)
  root.addEventListener("smart-listing:disconnect", record)
  return root
}

function record(event: Event) {
  const { listing } = (event as CustomEvent<{ listing: Listing }>).detail
  events.push(`${event.type.replace("smart-listing:", "")} ${listing.name}`)
}

// Mutation records are delivered in a microtask; a new task runs after it.
function mutationsDelivered() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

beforeEach(() => {
  adapterName = `recording-${++adapterCount}`
  calls = []
  events = []
  warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  document.addEventListener("smart-listing:connect", record)
})

afterEach(async () => {
  document.body.innerHTML = ""
  await mutationsDelivered()
  document.removeEventListener("smart-listing:connect", record)
  vi.restoreAllMocks()
})

describe("binding", () => {
  it("binds a list inserted later", async () => {
    register()
    const root = list("tickets")
    document.body.append(root)
    await mutationsDelivered()

    expect(calls).toEqual(["connect tickets"])
    expect(events).toEqual(["connect tickets"])
    expect(SmartListing.get("tickets")?.element).toBe(root)
  })

  it("binds the lists nested in an inserted node", async () => {
    register()
    const section = document.createElement("section")
    section.append(list("tickets"), list("users"))
    document.body.append(section)
    await mutationsDelivered()

    expect(calls).toEqual(["connect tickets", "connect users"])
    expect(events).toEqual(["connect tickets", "connect users"])
  })

  it("binds on turbo:load, and only once", async () => {
    register()
    document.body.append(list("tickets"))
    document.dispatchEvent(new Event("turbo:load"))
    expect(calls).toEqual(["connect tickets"])

    await mutationsDelivered()
    document.dispatchEvent(new Event("turbo:load"))
    expect(calls).toEqual(["connect tickets"])
    expect(events).toEqual(["connect tickets"])
  })

  it("uses the frame adapter when the attribute is missing", async () => {
    document.body.append(list("tickets", null))
    await mutationsDelivered()
    expect(SmartListing.get("tickets")).toBeUndefined()

    register("frame")
    expect(calls).toEqual(["connect tickets"])
  })
})

describe("unbinding", () => {
  it("disconnects a removed list once", async () => {
    register()
    const root = list("tickets")
    document.body.append(root)
    await mutationsDelivered()

    root.remove()
    await mutationsDelivered()
    document.body.append(document.createElement("p"))
    await mutationsDelivered()

    expect(calls).toEqual(["connect tickets", "disconnect tickets"])
    expect(events).toEqual(["connect tickets", "disconnect tickets"])
    expect(SmartListing.get("tickets")).toBeUndefined()
  })

  it("leaves a moved list bound", async () => {
    register()
    const root = list("tickets")
    const target = document.createElement("section")
    document.body.append(root, target)
    await mutationsDelivered()
    const listing = SmartListing.get("tickets")

    target.append(root)
    await mutationsDelivered()

    expect(calls).toEqual(["connect tickets"])
    expect(events).toEqual(["connect tickets"])
    expect(SmartListing.get("tickets")).toBe(listing)
  })

  it("disconnects a replaced list before it binds the new one, without a duplicate warning", async () => {
    register()
    const old = list("tickets")
    document.body.append(old)
    await mutationsDelivered()

    old.replaceWith(list("tickets"))
    await mutationsDelivered()

    expect(calls).toEqual(["connect tickets", "disconnect tickets", "connect tickets"])
    expect(warn).not.toHaveBeenCalled()
  })
})

describe("a list whose adapter is not registered", () => {
  it("waits, and binds when the adapter is registered", async () => {
    document.body.append(list("tickets"))
    await mutationsDelivered()
    expect(events).toEqual([])
    expect(SmartListing.get("tickets")).toBeUndefined()

    register()
    expect(calls).toEqual(["connect tickets"])
    expect(events).toEqual(["connect tickets"])
  })

  it("is named in one warning, at DOMContentLoaded or turbo:load and not before", async () => {
    document.body.append(list("tickets"), list("users"))
    await mutationsDelivered()
    expect(warn).not.toHaveBeenCalled()

    document.dispatchEvent(new Event("DOMContentLoaded"))
    expect(warn).toHaveBeenCalledTimes(1)
    const message = String(warn.mock.calls[0]?.[0])
    expect(message).toContain(adapterName)
    expect(message).toContain("tickets")
    expect(message).toContain("users")

    document.dispatchEvent(new Event("turbo:load"))
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe("two lists with one name", () => {
  it("binds both, warns once, and get() returns the first one still in the document", async () => {
    register()
    const first = list("tickets")
    const second = list("tickets")
    document.body.append(first, second)
    await mutationsDelivered()

    expect(calls).toEqual(["connect tickets", "connect tickets"])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toContain("tickets")
    expect(SmartListing.get("tickets")?.element).toBe(first)

    first.remove()
    expect(SmartListing.get("tickets")?.element).toBe(second)
    await mutationsDelivered()
    expect(SmartListing.get("tickets")?.element).toBe(second)
  })
})
