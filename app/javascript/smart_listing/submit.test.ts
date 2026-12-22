import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { type Adapter, SmartListing } from "./index"

let loads: { url: URL; history: string; signal: AbortSignal }[]

SmartListing.registerAdapter(
  "recording",
  class implements Adapter {
    connect() {}

    disconnect() {}

    load(url: URL, options: Parameters<Adapter["load"]>[1]) {
      loads.push({ url, ...options })
      return Promise.resolve()
    }
  },
)

function mutationsDelivered() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

async function render(html: string, attributes = ""): Promise<HTMLElement> {
  document.body.innerHTML = `
    <div data-smart-listing="tickets" data-smart-listing-adapter="recording" ${attributes}>${html}</div>`
  await mutationsDelivered()
  return document.querySelector<HTMLElement>("[data-smart-listing]")!
}

function controlsForm(prefixed: (name: string) => string = (name) => `tickets[${name}]`): string {
  return `
    <form data-smart-listing-controls>
      <input data-smart-listing-control="search" name="${prefixed("q")}" value="fak">
      <input data-smart-listing-control="per-page" name="${prefixed("per_page")}" value="25">
    </form>`
}

function submit(selector = "form"): Event {
  const event = new Event("submit", { bubbles: true, cancelable: true })
  document.querySelector(selector)!.dispatchEvent(event)
  return event
}

function loadedQueries() {
  return loads.map(({ url }) => [...url.searchParams])
}

beforeEach(() => {
  loads = []
  history.replaceState(null, "", "/")
})

afterEach(async () => {
  document.body.innerHTML = ""
  await mutationsDelivered()
})

describe("submit of the controls form", () => {
  it("is prevented and loads the URL built from the fields, with history advance", async () => {
    history.replaceState(null, "", "/list?users[role]=agent&tickets[page]=3")
    await render(controlsForm(), `data-smart-listing-defaults="per_page=25"`)

    const event = submit()

    expect(event.defaultPrevented).toBe(true)
    expect(loads.map(({ url, history }) => [url.pathname, history])).toEqual([["/list", "advance"]])
    expect(loadedQueries()).toEqual([
      [
        ["users[role]", "agent"],
        ["tickets[q]", "fak"],
      ],
    ])
  })

  it.each([
    ["absent", "", (name: string) => `tickets[${name}]`],
    ["empty", `data-smart-listing-url-key=""`, (name: string) => name],
    ["none", `data-smart-listing-url-key="none"`, (name: string) => `tickets[${name}]`],
  ])("uses the list's parameters when the URL key attribute is %s", async (_, attribute, prefixed) => {
    history.replaceState(null, "", `/?${prefixed("page")}=3`)
    await render(controlsForm(prefixed), `${attribute} data-smart-listing-defaults="per_page=25"`)

    submit()

    expect(loadedQueries()).toEqual([[[prefixed("q"), "fak"]]])
  })

  it("leaves a row form in the list to the browser", async () => {
    await render(`<form class="row"></form>`)

    const event = submit()

    expect(event.defaultPrevented).toBe(false)
    expect(loads).toEqual([])
  })

  it("leaves the form of a nested list alone", async () => {
    await render(`
      <div data-smart-listing="comments" data-smart-listing-adapter="not-registered">
        <form data-smart-listing-controls></form>
      </div>`)

    const event = submit()

    expect(event.defaultPrevented).toBe(false)
    expect(loads).toEqual([])
  })

  it("loads nothing when the submit is already prevented", async () => {
    await render(controlsForm())
    document.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault())

    submit()

    expect(loads).toEqual([])
  })

  it("loads nothing once the list is unbound, and aborts the earlier load", async () => {
    const root = await render(controlsForm())
    submit()
    expect(loads[0]?.signal.aborted).toBe(false)

    root.remove()
    await mutationsDelivered()
    const event = new Event("submit", { bubbles: true, cancelable: true })
    root.querySelector("form")!.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(loads).toHaveLength(1)
    expect(loads[0]?.signal.aborted).toBe(true)
  })
})
