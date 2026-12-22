import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { type Adapter, SmartListing } from "./index"

interface Load {
  url: URL
  history: string
  signal: AbortSignal
  resolve: () => void
  reject: (error: Error) => void
}

let loads: Load[]

SmartListing.registerAdapter(
  "pending",
  class implements Adapter {
    connect() {}

    disconnect() {}

    load(url: URL, options: Parameters<Adapter["load"]>[1]) {
      return new Promise<void>((resolve, reject) => loads.push({ url, ...options, resolve, reject }))
    }
  },
)

const realSetTimeout = setTimeout

function pendingWorkDone() {
  return new Promise((resolve) => realSetTimeout(resolve, 0))
}

const CONTROLS = `
  <form data-smart-listing-controls>
    <input type="search" data-smart-listing-control="search" name="tickets[q]">
    <select data-smart-listing-control="filter" name="tickets[status]">
      <option value="">Any</option><option value="open">Open</option><option value="closed">Closed</option>
    </select>
    <input type="radio" data-smart-listing-control="filter" name="tickets[priority]" value="" checked>
    <input type="radio" data-smart-listing-control="filter" name="tickets[priority]" value="high">
    <input type="checkbox" data-smart-listing-control="filter" name="tickets[tags][]" value="bug">
    <input data-smart-listing-control="my-kind" name="tickets[due]">
    <select data-smart-listing-control="per-page" name="tickets[per_page]">
      <option>10</option><option selected>25</option>
    </select>
  </form>`

async function render(html: string): Promise<HTMLElement> {
  document.body.innerHTML = `
    <div data-smart-listing="tickets" data-smart-listing-adapter="pending"
         data-smart-listing-defaults="per_page=25">${html}</div>`
  await pendingWorkDone()
  return find("[data-smart-listing]")
}

function find<T extends HTMLElement = HTMLInputElement>(selector: string): T {
  return document.querySelector<T>(selector)!
}

function named(name: string, value?: string): HTMLInputElement {
  return find(`[name="tickets[${name}]"]${value === undefined ? "" : `[value="${value}"]`}`)
}

function bugTag(): HTMLInputElement {
  return find(`[name="tickets[tags][]"]`)
}

function type(text: string, field = named("q")) {
  field.value = text
  field.dispatchEvent(new Event("input", { bubbles: true }))
}

function change(field: HTMLInputElement, value = field.value) {
  field.value = value
  field.dispatchEvent(new Event("change", { bubbles: true }))
}

function clickIsTaken(selector: string, init: MouseEventInit = {}): boolean {
  let taken = false
  const keepBrowserOnPage = (event: Event) => {
    taken = event.defaultPrevented
    event.preventDefault()
  }
  window.addEventListener("click", keepBrowserOnPage, { once: true })
  find(selector).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }))
  return taken
}

function submit() {
  find("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
}

function showPage(persisted: boolean) {
  window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }))
}

function requested() {
  return loads.map(({ url, history }) => [decodeURIComponent(url.search), history])
}

beforeEach(() => {
  loads = []
  history.replaceState(null, "", "/")
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
})

afterEach(async () => {
  document.body.innerHTML = ""
  await pendingWorkDone()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("typing in a search", () => {
  it("loads once, 300 ms after the last input, with history replace", async () => {
    await render(CONTROLS)

    for (const text of ["f", "fa", "fak", "fakt", "faktu"]) {
      type(text)
      vi.advanceTimersByTime(299)
    }
    expect(loads).toEqual([])
    vi.advanceTimersByTime(1)

    expect(requested()).toEqual([["?tickets[q]=faktu", "replace"]])
  })

  it("waits as long as the control's own debounce", async () => {
    await render(`
      <input data-smart-listing-control="search" data-smart-listing-debounce="50" name="tickets[q]">`)

    type("fak")
    vi.advanceTimersByTime(49)
    expect(loads).toEqual([])
    vi.advanceTimersByTime(1)

    expect(loads).toHaveLength(1)
  })

  it("loads once when the form is submitted during the debounce", async () => {
    await render(CONTROLS)

    type("fak")
    submit()
    vi.runAllTimers()

    expect(requested()).toEqual([["?tickets[q]=fak", "advance"]])
  })

  it("loads nothing on the change event", async () => {
    await render(CONTROLS)

    change(named("q"), "fak")
    vi.runAllTimers()

    expect(loads).toEqual([])
  })

  it("adds a history entry when the control asks for it", async () => {
    await render(`
      <input data-smart-listing-control="search" data-smart-listing-history="advance" name="tickets[q]">`)

    type("fak")
    vi.runAllTimers()

    expect(requested()).toEqual([["?tickets[q]=fak", "advance"]])
  })

  it("adds the history entry of an unfinished filter load it aborts, and replaces it afterwards", async () => {
    await render(CONTROLS)
    change(named("status"), "open")

    type("f")
    vi.runAllTimers()
    type("fa")
    vi.runAllTimers()
    loads[2]?.resolve()
    await pendingWorkDone()
    type("fak")
    vi.runAllTimers()

    expect(loads.map(({ history }) => history)).toEqual(["advance", "advance", "advance", "replace"])
  })
})

describe("change of a control", () => {
  it.each([
    ["a select", () => change(named("status"), "open"), "?tickets[status]=open"],
    [
      "a radio button",
      () => {
        named("priority", "high").checked = true
        change(named("priority", "high"))
      },
      "?tickets[priority]=high",
    ],
    [
      "a checkbox",
      () => {
        bugTag().checked = true
        change(bugTag())
      },
      "?tickets[tags][]=bug",
    ],
    ["an unknown kind", () => change(named("due"), "today"), "?tickets[due]=today"],
    ["per page", () => change(named("per_page"), "10"), "?tickets[per_page]=10"],
  ])("loads page 1 at once, with history advance, after %s", async (_, act, search) => {
    history.replaceState(null, "", "/?tickets[page]=3")
    await render(CONTROLS)

    act()

    expect(requested()).toEqual([[search, "advance"]])
  })

  it("replaces the history entry when the control asks for it", async () => {
    await render(`<input data-smart-listing-control="filter" data-smart-listing-history="replace" name="tickets[due]">`)

    change(named("due"), "today")

    expect(requested()).toEqual([["?tickets[due]=today", "replace"]])
  })

  it("loads nothing for a field that is not a control", async () => {
    await render(`<input name="tickets[title]">`)

    change(named("title"), "x")

    expect(loads).toEqual([])
  })
})

describe("click on a page or per-page link", () => {
  function link(kind: string, search: string, attributes = "") {
    return `<a data-smart-listing-control="${kind}" href="/${search}" ${attributes}>go</a>`
  }

  it("takes only the page from a link with old parameters", async () => {
    history.replaceState(null, "", "/?users[page]=4&tickets[sort]=title&tickets[direction]=asc")
    await render(CONTROLS + link("page", "?users[page]=1&tickets[q]=old&tickets[page]=2"))

    expect(clickIsTaken("a")).toBe(true)
    expect(requested()).toEqual([
      ["?users[page]=4&tickets[sort]=title&tickets[direction]=asc&tickets[page]=2", "advance"],
    ])
  })

  it("goes to page 1 through a link without the parameter", async () => {
    history.replaceState(null, "", "/?tickets[page]=2")
    await render(CONTROLS + link("page", ""))

    clickIsTaken("a")

    expect(requested()).toEqual([["", "advance"]])
  })

  it("goes to page 1 of a search whose debounce is still pending, in one load", async () => {
    await render(CONTROLS + link("page", "?tickets[page]=2"))

    type("fak")
    clickIsTaken("a")
    vi.runAllTimers()

    expect(requested()).toEqual([["?tickets[q]=fak", "advance"]])
  })

  it("takes the per-page value and goes to page 1", async () => {
    history.replaceState(null, "", "/?tickets[page]=3")
    await render(link("per-page", "?tickets[per_page]=50&tickets[page]=3"))

    clickIsTaken("a")

    expect(requested()).toEqual([["?tickets[per_page]=50", "advance"]])
  })

  it("replaces the history entry when the link asks for it", async () => {
    await render(link("page", "?tickets[page]=2", `data-smart-listing-history="replace"`))

    clickIsTaken("a")

    expect(requested()).toEqual([["?tickets[page]=2", "replace"]])
  })

  it.each([
    ["ctrl", "", { ctrlKey: true }],
    ["meta", "", { metaKey: true }],
    ["shift", "", { shiftKey: true }],
    ["alt", "", { altKey: true }],
    ["the middle button", "", { button: 1 }],
    ["another target", `target="_blank"`, {}],
    ["a download", "download", {}],
  ])("leaves a click with %s to the browser", async (_, attributes, init) => {
    await render(link("page", "?tickets[page]=2", attributes))

    expect(clickIsTaken("a", init)).toBe(false)
    expect(loads).toEqual([])
  })

  it("leaves a prevented click and a link of another kind alone", async () => {
    await render(link("page", "?tickets[page]=2") + link("my-kind", "?tickets[page]=2", `id="other"`))
    find("a").addEventListener("click", (event) => event.preventDefault())

    clickIsTaken("a")

    expect(clickIsTaken("#other")).toBe(false)
    expect(loads).toEqual([])
  })
})

describe("click on reset", () => {
  it.each([
    ["link", `<a id="reset" data-smart-listing-control="reset" href="/">Reset</a>`],
    ["button", `<button data-smart-listing-control="reset"><b id="reset">Reset</b></button>`],
  ])("clears only this list and its fields, with a %s", async (_, html) => {
    history.replaceState(null, "", "/?users[role]=agent&tickets[page]=2&tickets[sort]=title&tickets[direction]=asc")
    await render(CONTROLS + html)
    named("q").value = "fak"
    named("status").value = "open"
    named("priority", "high").checked = true
    bugTag().checked = true
    named("per_page").value = "10"

    expect(clickIsTaken("#reset")).toBe(true)
    expect(requested()).toEqual([["?users[role]=agent", "advance"]])
    expect([named("q").value, named("status").value, named("per_page").value]).toEqual(["", "", "25"])
    expect(named("priority", "").checked).toBe(true)
    expect(bugTag().checked).toBe(false)
  })
})

describe("a load in flight", () => {
  const PAGE_LINK = `<a data-smart-listing-control="page" href="/?tickets[page]=2">2</a>`
  const SORT_FIELD = `<input data-smart-listing-control="my-kind" name="tickets[sort]" value="title">`

  function requestedPages() {
    return loads.map(({ url }) => url.searchParams.get("tickets[page]"))
  }

  beforeEach(async () => {
    history.replaceState(null, "", "/?tickets[sort]=title&tickets[direction]=asc")
    await render(PAGE_LINK + SORT_FIELD)
    clickIsTaken("a")
  })

  it("is aborted by the next one, which keeps its change", () => {
    change(named("sort"), "status")

    expect(loads.map(({ signal }) => signal.aborted)).toEqual([true, false])
    expect(requestedPages()).toEqual(["2", "2"])
  })

  it("is no longer the base once it settles", async () => {
    loads[0]?.resolve()
    await pendingWorkDone()

    change(named("sort"), "status")

    expect(requestedPages()).toEqual(["2", null])
  })

  it("stays the base when an older, aborted one fails", async () => {
    change(named("sort"), "status")
    loads[0]?.reject(new Error("aborted"))
    await pendingWorkDone()

    change(named("sort"), "title")

    expect(requestedPages()).toEqual(["2", "2", "2"])
  })
})

it("leaves the controls of a nested list alone", async () => {
  await render(`
    <div data-smart-listing="comments" data-smart-listing-adapter="not-registered">
      <input data-smart-listing-control="search" name="tickets[q]">
      <input data-smart-listing-control="filter" name="tickets[status]">
      <a data-smart-listing-control="page" href="/?tickets[page]=2">2</a>
    </div>`)

  type("fak")
  change(named("status"), "open")
  vi.runAllTimers()

  expect(clickIsTaken("a")).toBe(false)
  expect(loads).toEqual([])
})

it("loads nothing once the list is unbound with a debounce pending", async () => {
  const root = await render(CONTROLS)
  type("fak")

  root.remove()
  await pendingWorkDone()
  vi.runAllTimers()
  root.querySelector("select")!.dispatchEvent(new Event("change", { bubbles: true }))

  expect(loads).toEqual([])
})

describe("a page shown again by Back", () => {
  async function leaveWithAFilter() {
    history.replaceState(null, "", "/?tickets[status]=open&tickets[page]=2")
    await render(CONTROLS)
    change(named("status"), "closed")
    named("q").value = "fak"
  }

  it("shows the fields of its URL, which is the base of the next load again", async () => {
    await leaveWithAFilter()

    showPage(true)
    expect([named("q").value, named("status").value, named("per_page").value]).toEqual(["", "open", "25"])

    submit()
    expect(requested()[1]).toEqual(["?tickets[page]=2&tickets[status]=open", "advance"])
  })

  it("shows the fields of its URL when the browser loaded the page anew", async () => {
    await leaveWithAFilter()
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: "back_forward" } as PerformanceNavigationTiming])

    showPage(false)

    expect(named("status").value).toBe("open")
  })

  it("keeps the fields when the page is shown for the first time", async () => {
    await leaveWithAFilter()

    showPage(false)

    expect(named("status").value).toBe("closed")
  })

  it("drops a search whose debounce was pending", async () => {
    await render(CONTROLS)
    type("fak")

    showPage(true)
    vi.runAllTimers()

    expect(loads).toEqual([])
  })
})
