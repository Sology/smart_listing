import { afterEach, describe, expect, it } from "vitest"

import { markSorted, readFields } from "./controls"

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

  it("takes the value attribute of an element that is not a native field", () => {
    const html = `<ticket-status data-smart-listing-control="ticket-status" name="status" value="open"></ticket-status>`

    expect(fields(html)).toEqual({ status: ["open"] })
  })

  it("prefers the string value property of an element over its attribute", () => {
    const root = render(`<ticket-status data-smart-listing-control="filter" name="status" value="open"></ticket-status>`)
    Object.assign(root.querySelector("ticket-status")!, { value: "closed" })

    expect(Object.fromEntries(readFields(root))).toEqual({ status: ["closed"] })
  })

  it("gives several values for an element whose value property is an array", () => {
    const root = render(`<tag-picker data-smart-listing-control="filter" name="tags[]"></tag-picker>`)
    Object.assign(root.querySelector("tag-picker")!, { value: ["bug", "billing"] })

    expect(Object.fromEntries(readFields(root))).toEqual({ "tags[]": ["bug", "billing"] })
  })

  it("skips an element with neither a value property nor a value attribute, and a disabled one", () => {
    const html = `
      <ticket-status data-smart-listing-control="filter" name="status"></ticket-status>
      <ticket-status data-smart-listing-control="filter" name="priority" value="high" disabled></ticket-status>`

    expect(fields(html)).toEqual({})
  })

  it("reads a control outside the form but inside the root", () => {
    const html = `
      <form></form>
      <input data-smart-listing-control="per-page" name="per_page" value="50">`

    expect(fields(html)).toEqual({ per_page: ["50"] })
  })
})

describe("markSorted", () => {
  const sortLink = (column: string) =>
    `<a href="#" data-smart-listing-control="sort" data-smart-listing-sort="${column}">${column}</a>`

  function ariaSorts(root: HTMLElement) {
    return Array.from(root.querySelectorAll("th, [role='columnheader'], p"), (el) => el.getAttribute("aria-sort"))
  }

  const table = `
    <table><tr><th aria-sort="descending">${sortLink("created_at")}</th><th>${sortLink("title")}</th></tr></table>
    <div role="columnheader">${sortLink("status")}</div>`

  it("sets, moves and clears aria-sort on the column headers", () => {
    const root = render(table)

    markSorted(root, { column: "title", direction: "asc" })
    expect(ariaSorts(root)).toEqual([null, "ascending", null])

    markSorted(root, { column: "status", direction: "desc" })
    expect(ariaSorts(root)).toEqual([null, null, "descending"])

    markSorted(root, { column: "priority", direction: "asc" })
    expect(ariaSorts(root)).toEqual([null, null, null])
  })

  it("keeps the mark of a header that holds the sorted column and another one", () => {
    const root = render(`<table><tr><th>${sortLink("name")} ${sortLink("email")}</th></tr></table>`)

    markSorted(root, { column: "name", direction: "asc" })

    expect(ariaSorts(root)).toEqual(["ascending"])
  })

  it("skips a control outside a column header", () => {
    const root = render(`<p>${sortLink("title")}</p>`)

    markSorted(root, { column: "title", direction: "asc" })

    expect(root.querySelectorAll("[aria-sort]")).toHaveLength(0)
  })

  it("leaves what the server rendered when the sorting is not known", () => {
    const root = render(table)

    markSorted(root, undefined)

    expect(ariaSorts(root)).toEqual(["descending", null, null])
  })

  it("leaves a nested list untouched", () => {
    const root = render(`
      <div data-smart-listing="comments">
        <table><tr><th aria-sort="descending">${sortLink("title")}</th></tr></table>
      </div>`)

    markSorted(root, { column: "title", direction: "asc" })

    expect(ariaSorts(root)).toEqual(["descending"])
  })
})
