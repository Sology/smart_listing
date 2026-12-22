import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { type Adapter, SmartListing } from "./index"

let loads: { url: URL; history: string; signal: AbortSignal }[]
let outcome: () => Promise<void>
let prevented: boolean

SmartListing.registerAdapter(
  "recording",
  class implements Adapter {
    connect() {}

    disconnect() {}

    load(url: URL, options: Parameters<Adapter["load"]>[1]) {
      loads.push({ url, ...options })
      return outcome()
    }
  },
)

function settled() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function rejectedLoad(): Promise<void> {
  const rejected = Promise.reject(new Error("500"))
  const then = rejected.then.bind(rejected)
  void then(undefined, () => {})
  // WHY: the core leaves a rejection unhandled until the error event exists, which would fail the test run
  rejected.then = ((...handlers: Parameters<typeof then>) => {
    const derived = then(...handlers)
    derived.catch(() => {})
    return derived
  }) as typeof rejected.then
  return rejected
}

const DEFAULTS = "sort=created_at&direction=desc&per_page=25"

async function render(html: string, attributes = ""): Promise<HTMLElement> {
  document.body.innerHTML = `
    <div data-smart-listing="tickets" data-smart-listing-adapter="recording"
         data-smart-listing-defaults="${DEFAULTS}" ${attributes}>${html}</div>`
  await settled()
  return document.querySelector<HTMLElement>("[data-smart-listing]")!
}

function sortLink(column: string, attributes = ""): string {
  return `<a href="#" id="${column}" data-smart-listing-control="sort" data-smart-listing-sort="${column}"
    ${attributes}><span>${column}</span></a>`
}

const table = `<table><tr><th>${sortLink("title")}</th><th>${sortLink("created_at")}</th></tr></table>`

function click(selector: string, init: MouseEventInit = {}): boolean {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init })
  document.querySelector(selector)!.dispatchEvent(event)
  return prevented
}

function loadedQueries() {
  return loads.map(({ url }) => [...url.searchParams])
}

function ariaSorts() {
  return Array.from(document.querySelectorAll("th"), (th) => th.getAttribute("aria-sort"))
}

function visit(query: string) {
  history.replaceState(null, "", `/list${query}`)
}

function recordAndStopNavigation(event: Event) {
  prevented = event.defaultPrevented
  event.preventDefault()
}

beforeEach(() => {
  loads = []
  outcome = () => Promise.resolve()
  visit("")
  window.addEventListener("click", recordAndStopNavigation)
})

afterEach(async () => {
  window.removeEventListener("click", recordAndStopNavigation)
  document.body.innerHTML = ""
  await settled()
})

describe("AC-16: a click on a sort control", () => {
  it("sorts another column ascending, with history advance", async () => {
    await render(table)

    expect(click("#title span")).toBe(true)

    expect(loads.map(({ url, history }) => [url.pathname, history])).toEqual([["/list", "advance"]])
    expect(loadedQueries()).toEqual([
      [
        ["tickets[sort]", "title"],
        ["tickets[direction]", "asc"],
      ],
    ])
  })

  it.each([
    ["asc", "desc"],
    ["desc", "asc"],
  ])("turns the sorted column from %s to %s", async (from, to) => {
    visit(`?tickets[sort]=title&tickets[direction]=${from}`)
    await render(table)

    click("#title")

    expect(loads[0]?.url.searchParams.get("tickets[direction]")).toBe(to)
  })

  it("toggles the column of the default sort", async () => {
    await render(table)

    click("#created_at")

    expect(loadedQueries()).toEqual([
      [
        ["tickets[sort]", "created_at"],
        ["tickets[direction]", "asc"],
      ],
    ])
  })

  it("leaves both parameters out when they equal the default", async () => {
    visit("?tickets[sort]=created_at&tickets[direction]=asc")
    await render(table)

    click("#created_at")

    expect(loadedQueries()).toEqual([[]])
  })

  it("keeps the page and another list's parameters", async () => {
    visit("?users[sort]=name&tickets[page]=2")
    await render(table)

    click("#title")

    expect(loadedQueries()).toEqual([
      [
        ["users[sort]", "name"],
        ["tickets[page]", "2"],
        ["tickets[sort]", "title"],
        ["tickets[direction]", "asc"],
      ],
    ])
  })

  it("takes a field that was not submitted and goes back to page 1", async () => {
    visit("?tickets[page]=3")
    await render(`<input data-smart-listing-control="search" name="tickets[q]" value="fak">${table}`)

    click("#title")

    expect(loadedQueries()).toEqual([
      [
        ["tickets[q]", "fak"],
        ["tickets[sort]", "title"],
        ["tickets[direction]", "asc"],
      ],
    ])
  })

  it("writes unprefixed parameters under an empty URL key", async () => {
    visit("?sort=title&direction=asc")
    await render(table, `data-smart-listing-url-key=""`)

    click("#title")

    expect(loadedQueries()).toEqual([
      [
        ["sort", "title"],
        ["direction", "desc"],
      ],
    ])
  })

  it("replaces the history entry when the control asks for it", async () => {
    await render(sortLink("title", `data-smart-listing-history="replace"`))

    click("#title")

    expect(loads.map(({ history }) => history)).toEqual(["replace"])
  })

  it("loads once from a button in the form, without submitting it", async () => {
    await render(`
      <form data-smart-listing-controls>
        <button data-smart-listing-control="sort" data-smart-listing-sort="title">Title</button>
      </form>`)
    const submitted = vi.fn()
    document.querySelector("form")!.addEventListener("submit", submitted)

    click("button")

    expect(submitted).not.toHaveBeenCalled()
    expect(loads.map(({ url }) => url.searchParams.get("tickets[sort]"))).toEqual(["title"])
  })
})

describe("AC-16: a click left to the browser", () => {
  it.each<[string, MouseEventInit]>([
    ["ctrl", { ctrlKey: true }],
    ["meta", { metaKey: true }],
    ["shift", { shiftKey: true }],
    ["alt", { altKey: true }],
    ["the middle button", { button: 1 }],
  ])("loads nothing for a click with %s", async (_, init) => {
    await render(table)

    expect(click("#title", init)).toBe(false)
    expect(loads).toEqual([])
  })

  it.each([`target="_blank"`, "download"])("loads nothing for a link with %s", async (attribute) => {
    await render(sortLink("title", attribute))

    expect(click("#title")).toBe(false)
    expect(loads).toEqual([])
  })

  it("takes a link whose target is the same window", async () => {
    await render(sortLink("title", `target="_self"`))

    expect(click("#title")).toBe(true)
    expect(loads).toHaveLength(1)
  })

  it("loads nothing when the click is already prevented", async () => {
    await render(table)
    document.querySelector("#title")!.addEventListener("click", (event) => event.preventDefault())

    click("#title")

    expect(loads).toEqual([])
  })

  it("loads nothing for a control of a nested list", async () => {
    await render(`
      <div data-smart-listing="comments" data-smart-listing-adapter="not-registered">${sortLink("title")}</div>`)

    expect(click("#title")).toBe(false)
    expect(loads).toEqual([])
  })

  it("loads nothing once the list is unbound", async () => {
    const root = await render(table)
    root.remove()
    await settled()

    const event = new MouseEvent("click", { bubbles: true, cancelable: true })
    root.querySelector("#title")!.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(loads).toEqual([])
  })
})

describe("AC-16: aria-sort", () => {
  it("is set when the list is bound, from the location", async () => {
    visit("?tickets[sort]=title&tickets[direction]=asc")

    await render(table)

    expect(ariaSorts()).toEqual(["ascending", null])
  })

  it("follows a load that resolves, from the URL it loaded", async () => {
    await render(table)
    expect(ariaSorts()).toEqual([null, "descending"])

    click("#title")
    await settled()

    expect(ariaSorts()).toEqual(["ascending", null])
  })

  it("follows a load started by a submit", async () => {
    await render(`<form data-smart-listing-controls></form>${table}`)
    visit("?tickets[sort]=title&tickets[direction]=desc")

    document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await settled()

    expect(ariaSorts()).toEqual(["descending", null])
  })

  it("is unchanged after a load that rejects", async () => {
    outcome = rejectedLoad
    await render(table)

    click("#title")
    await settled()

    expect(loads).toHaveLength(1)
    expect(ariaSorts()).toEqual([null, "descending"])
  })

  it("is unchanged after a load that was aborted", async () => {
    let finish = (): void => {}
    outcome = () => new Promise<void>((resolve) => (finish = resolve))
    const root = await render(table)
    click("#title")

    root.remove()
    await settled()
    finish()
    await settled()

    expect(loads[0]?.signal.aborted).toBe(true)
    expect(Array.from(root.querySelectorAll("th"), (th) => th.getAttribute("aria-sort"))).toEqual([null, "descending"])
  })
})
