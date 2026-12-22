import { afterEach, describe, expect, it } from "vitest"

import { controlPolicy, readFields, writeFields } from "./controls"

function render(html: string): HTMLElement {
  document.body.innerHTML = `<div data-smart-listing="tickets">${html}</div>`
  return document.querySelector<HTMLElement>("[data-smart-listing]")!
}

function fields(html: string) {
  return Object.fromEntries(readFields(render(html)))
}

afterEach(() => {
  document.body.innerHTML = ""
})

describe("readFields", () => {
  it("reads inputs, selects and textareas by their exact name, whatever their kind", () => {
    const html = `
      <input data-smart-listing-control="search" name="tickets[q]" value="fak">
      <select data-smart-listing-control="filter" name="tickets[status]">
        <option value="">Any</option><option value="open" selected>Open</option>
      </select>
      <textarea data-smart-listing-control="my-kind" name="note">late</textarea>`

    expect(fields(html)).toEqual({ "tickets[q]": ["fak"], "tickets[status]": ["open"], note: ["late"] })
  })

  it("skips links, buttons and inputs that act as buttons", () => {
    const html = `
      <a data-smart-listing-control="page" name="a" href="#">2</a>
      <button data-smart-listing-control="filter" name="b" value="1">Go</button>
      <input type="submit" data-smart-listing-control="filter" name="c" value="1">
      <input type="button" data-smart-listing-control="filter" name="d" value="1">
      <input type="reset" data-smart-listing-control="filter" name="e" value="1">
      <input type="image" data-smart-listing-control="filter" name="f" value="1">`

    expect(fields(html)).toEqual({})
  })

  it("skips a disabled control", () => {
    expect(fields(`<input data-smart-listing-control="filter" name="a" value="1" disabled>`)).toEqual({})
  })

  it("gives the checked values of checkboxes and radio buttons", () => {
    const html = `
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="bug" checked>
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="account">
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="billing" checked>
      <input type="radio" data-smart-listing-control="filter" name="priority" value="">
      <input type="radio" data-smart-listing-control="filter" name="priority" value="high" checked>`

    expect(fields(html)).toEqual({ "tags[]": ["bug", "billing"], priority: ["high"] })
  })

  it("keeps the name of an unchecked group, with no values", () => {
    const html = `
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="bug">
      <input type="radio" data-smart-listing-control="filter" name="priority" value="high">`

    expect(fields(html)).toEqual({ "tags[]": [], priority: [] })
  })

  it("gives every selected option of a multiple select", () => {
    const html = `
      <select multiple data-smart-listing-control="filter" name="roles[]">
        <option value="admin" selected>Admin</option>
        <option value="agent">Agent</option>
        <option value="guest" selected>Guest</option>
      </select>`

    expect(fields(html)).toEqual({ "roles[]": ["admin", "guest"] })
  })

  it("skips inputs without the control attribute", () => {
    expect(fields(`<input type="hidden" name="users[q]" value="ania">`)).toEqual({})
  })

  it("skips the controls of a nested list", () => {
    const html = `
      <div data-smart-listing="comments">
        <input data-smart-listing-control="search" name="comments[q]" value="x">
      </div>`

    expect(fields(html)).toEqual({})
  })

  it("reads a control outside the form but inside the root", () => {
    const html = `
      <form></form>
      <input data-smart-listing-control="per-page" name="per_page" value="50">`

    expect(fields(html)).toEqual({ per_page: ["50"] })
  })
})

describe("controlPolicy", () => {
  function policy(attributes: string) {
    return controlPolicy(render(`<input ${attributes}>`).querySelector("input")!)
  }

  it("replaces the history entry for a search, after 300 ms", () => {
    expect(policy(`data-smart-listing-control="search"`)).toEqual({ history: "replace", debounce: 300 })
  })

  it.each(["filter", "sort", "page", "per-page", "reset", "my-kind", "constructor"])(
    "adds a history entry for %s, at once",
    (kind) => {
      expect(policy(`data-smart-listing-control="${kind}"`)).toEqual({ history: "advance", debounce: 0 })
    },
  )

  it("takes the history from the control's attribute", () => {
    const search = `data-smart-listing-control="search" data-smart-listing-history="advance"`
    const filter = `data-smart-listing-control="filter" data-smart-listing-history="replace"`

    expect(policy(search).history).toBe("advance")
    expect(policy(filter).history).toBe("replace")
  })

  it.each([
    ["500", 500],
    ["0", 0],
  ])("takes the debounce %s from the control's attribute", (value, debounce) => {
    const attributes = `data-smart-listing-control="search" data-smart-listing-debounce="${value}"`

    expect(policy(attributes).debounce).toBe(debounce)
  })

  it.each(["", " ", "soon", "-1", "Infinity"])("ignores the invalid override %j", (value) => {
    const attributes = `
      data-smart-listing-control="search"
      data-smart-listing-history="${value}"
      data-smart-listing-debounce="${value}"`

    expect(policy(attributes)).toEqual({ history: "replace", debounce: 300 })
  })
})

describe("writeFields", () => {
  function written(html: string, values: Record<string, string[]>): HTMLElement {
    const root = render(html)
    writeFields(root, (name) => values[name] ?? [])
    return root
  }

  function checkedValues(root: HTMLElement): string[] {
    return Array.from(root.querySelectorAll("input"))
      .filter((input) => input.checked)
      .map((input) => input.value)
  }

  it("sets a text field, and empties it without a value", () => {
    const html = `
      <input data-smart-listing-control="search" name="q" value="old">
      <textarea data-smart-listing-control="filter" name="note">old</textarea>`

    expect(Object.fromEntries(readFields(written(html, { q: ["fak"] })))).toEqual({ q: ["fak"], note: [""] })
  })

  it("gives text fields with one name their values in order", () => {
    const html = `
      <input data-smart-listing-control="filter" name="range[]" value="1">
      <input data-smart-listing-control="filter" name="range[]" value="2">`

    expect(readFields(written(html, { "range[]": ["5", "9"] })).get("range[]")).toEqual(["5", "9"])
  })

  it.each([
    ["the option with the value", ["closed"], "closed"],
    ["the empty option without a value", [], ""],
    ["the first option when none has the value", ["archived"], "open"],
  ])("selects %s", (_, values, selected) => {
    const html = `
      <select data-smart-listing-control="filter" name="status">
        <option value="open">Open</option>
        <option value="">Any</option>
        <option value="closed">Closed</option>
        <option value="pending" selected>Pending</option>
      </select>`

    expect(written(html, { status: values }).querySelector("select")!.value).toBe(selected)
  })

  it("selects the first option without a value when no option is empty", () => {
    const html = `
      <select data-smart-listing-control="per-page" name="per_page">
        <option value="10">10</option><option value="25" selected>25</option>
      </select>`

    expect(written(html, {}).querySelector("select")!.value).toBe("10")
  })

  it("selects exactly the given options of a multiple select", () => {
    const html = `
      <select multiple data-smart-listing-control="filter" name="roles[]">
        <option value="admin" selected>Admin</option>
        <option value="agent">Agent</option>
        <option value="guest">Guest</option>
      </select>`

    expect(readFields(written(html, { "roles[]": ["agent", "guest"] })).get("roles[]")).toEqual(["agent", "guest"])
    expect(readFields(written(html, {})).get("roles[]")).toEqual([])
  })

  it("checks the radio button with the value, or the empty one without a value", () => {
    const html = `
      <input type="radio" data-smart-listing-control="filter" name="priority" value="">
      <input type="radio" data-smart-listing-control="filter" name="priority" value="low" checked>
      <input type="radio" data-smart-listing-control="filter" name="priority" value="high">`

    expect(checkedValues(written(html, { priority: ["high"] }))).toEqual(["high"])
    expect(checkedValues(written(html, {}))).toEqual([""])
  })

  it("checks exactly the given values of a checkbox group", () => {
    const html = `
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="bug" checked>
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="account">
      <input type="checkbox" data-smart-listing-control="filter" name="tags[]" value="billing">`

    expect(checkedValues(written(html, { "tags[]": ["account", "billing"] }))).toEqual(["account", "billing"])
    expect(checkedValues(written(html, {}))).toEqual([])
  })

  it("leaves disabled controls, nested lists and other inputs as they are", () => {
    const html = `
      <input data-smart-listing-control="filter" name="a" value="1" disabled>
      <input name="b" value="2">
      <div data-smart-listing="comments">
        <input data-smart-listing-control="search" name="c" value="3">
      </div>`
    const root = written(html, { a: ["x"], b: ["x"], c: ["x"] })

    expect(Array.from(root.querySelectorAll("input"), (input) => input.value)).toEqual(["1", "2", "3"])
  })

  it("dispatches no event", () => {
    const root = render(`<input data-smart-listing-control="search" name="q" value="old">`)
    const events: string[] = []
    for (const type of ["input", "change"]) root.addEventListener(type, () => events.push(type))

    writeFields(root, () => ["fak"])

    expect(events).toEqual([])
  })
})
