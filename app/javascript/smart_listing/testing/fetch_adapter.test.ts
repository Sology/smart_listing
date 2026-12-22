import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SmartListing } from "../index"
import { FetchAdapter } from "./fetch_adapter"

SmartListing.registerAdapter("fetch", FetchAdapter)

const fetchStub = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>()

function mutationsDelivered() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function list(name: string, row: string): string {
  return `
    <div data-smart-listing="${name}" data-smart-listing-adapter="fetch">
      <form data-smart-listing-controls>
        <input data-smart-listing-control="search" name="${name}[q]" value="fak">
      </form>
      <div data-smart-listing-results><p>${row}</p></div>
    </div>`
}

async function render(html: string): Promise<void> {
  document.body.innerHTML = html
  await mutationsDelivered()
}

function respondWith(html: string, status = 200): void {
  fetchStub.mockImplementation(async () => new Response(html, { status }))
}

function submit(name: string): void {
  const form = document.querySelector(`[data-smart-listing="${name}"] form`)!
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
}

function rows(): (string | null)[] {
  return Array.from(document.querySelectorAll("[data-smart-listing-results] p"), (row) => row.textContent)
}

function connectedAdapter(name: string): FetchAdapter {
  const adapter = new FetchAdapter()
  adapter.connect(SmartListing.get(name)!)
  return adapter
}

const url = new URL("/?tickets[page]=2", location.href)
const { signal } = new AbortController()

beforeEach(() => {
  vi.stubGlobal("fetch", fetchStub)
  history.replaceState(null, "", "/")
})

afterEach(async () => {
  document.body.innerHTML = ""
  await mutationsDelivered()
  fetchStub.mockReset()
  vi.unstubAllGlobals()
})

describe("a list with the fetch adapter", () => {
  it("binds and is returned by SmartListing.get()", async () => {
    await render(list("tickets", "old ticket"))

    expect(SmartListing.get("tickets")?.element).toBe(document.querySelector("[data-smart-listing]"))
  })

  it("requests the URL built by the core, shows the rows and puts the URL in location", async () => {
    history.replaceState(null, "", "/list?tickets[page]=3")
    await render(list("tickets", "old ticket"))
    respondWith(list("tickets", "new ticket"))

    submit("tickets")
    await mutationsDelivered()

    const requested = fetchStub.mock.calls.map(([requestedUrl]) => requestedUrl)
    expect(requested.map(({ pathname, searchParams }) => [pathname, ...searchParams])).toEqual([
      ["/list", ["tickets[q]", "fak"]],
    ])
    expect(rows()).toEqual(["new ticket"])
    expect(location.href).toBe(requested[0]?.href)
  })

  it("changes only its own list when the response has a second one", async () => {
    await render(list("tickets", "old ticket") + list("users", "old user"))
    respondWith(list("users", "new user") + list("tickets", "new ticket"))

    submit("tickets")
    await mutationsDelivered()

    expect(rows()).toEqual(["new ticket", "old user"])
  })

  it.each([
    ["replace", 0],
    ["advance", 1],
  ] as const)("load() with history %s adds %i history entries", async (mode, added) => {
    await render(list("tickets", "old ticket"))
    respondWith(list("tickets", "new ticket"))
    const entries = history.length

    await connectedAdapter("tickets").load(url, { history: mode, signal })

    expect(history.length - entries).toBe(added)
    expect(location.href).toBe(url.href)
  })

  it("rejects load() with the status of a failed response and changes nothing", async () => {
    await render(list("tickets", "old ticket"))
    respondWith(list("tickets", "new ticket"), 500)

    const load = connectedAdapter("tickets").load(url, { history: "advance", signal })

    await expect(load).rejects.toMatchObject({ status: 500 })
    expect(rows()).toEqual(["old ticket"])
    expect(location.search).toBe("")
  })

  it("changes nothing when its root is removed while the response is pending", async () => {
    await render(list("tickets", "old ticket"))
    const root = document.querySelector("[data-smart-listing]")!
    let respond = (_: Response): void => {}
    fetchStub.mockImplementation(() => new Promise((resolve) => (respond = resolve)))
    submit("tickets")

    root.remove()
    await mutationsDelivered()
    respond(new Response(list("tickets", "new ticket")))
    await mutationsDelivered()

    expect(fetchStub).toHaveBeenCalledOnce()
    expect(root.querySelector("p")?.textContent).toBe("old ticket")
    expect(location.search).toBe("")
  })
})
