import { describe, expect, it } from "vitest"

import { paramName, requestUrl, resetUrl, stateValues } from "./url"

type Entries = [string, string][]

const tickets = {
  key: "tickets",
  defaults: new URLSearchParams("sort=created_at&direction=desc&per_page=25&state=all"),
}
const unprefixed = { key: "", defaults: tickets.defaults }

function url(entries: Entries, hash = "") {
  return new URL(`http://localhost/list?${new URLSearchParams(entries)}${hash}`)
}

function request(base: Entries, changes: Record<string, string[]>, list = tickets): Entries {
  return [...requestUrl(url(base), new Map(Object.entries(changes)), list).searchParams]
}

describe("paramName", () => {
  it("puts a parameter under the list's key", () => {
    expect(paramName("tickets", "page")).toBe("tickets[page]")
    expect(paramName("tickets", "tags[]")).toBe("tickets[tags][]")
  })

  it("returns the name unchanged under an empty key", () => {
    expect(paramName("", "tags[]")).toBe("tags[]")
  })
})

describe("requestUrl", () => {
  it("writes a change under the prefix", () => {
    expect(request([], { "tickets[q]": ["fak"] })).toEqual([["tickets[q]", "fak"]])
  })

  it("writes a change under an empty key", () => {
    expect(request([], { q: ["fak"] }, unprefixed)).toEqual([["q", "fak"]])
  })

  it("removes a parameter cleared with an empty value or with no values", () => {
    const base: Entries = [
      ["tickets[q]", "fak"],
      ["tickets[status]", "open"],
    ]

    expect(request(base, { "tickets[q]": [""], "tickets[status]": [] })).toEqual([])
  })

  it("leaves defaults out", () => {
    const changes = { "tickets[page]": ["1"], "tickets[per_page]": ["25"], "tickets[state]": ["all"] }

    expect(request([], changes)).toEqual([])
  })

  it("keeps sort and direction when only one of them is its default", () => {
    const changes = { "tickets[sort]": ["created_at"], "tickets[direction]": ["asc"] }

    expect(request([], changes)).toEqual([
      ["tickets[sort]", "created_at"],
      ["tickets[direction]", "asc"],
    ])
  })

  it("drops sort and direction when both are their defaults", () => {
    const changes = { "tickets[sort]": ["created_at"], "tickets[direction]": ["desc"] }

    expect(request([], changes)).toEqual([])
  })

  it("cleans the blank and default values left in the base", () => {
    const base: Entries = [
      ["tickets[q]", ""],
      ["tickets[per_page]", "25"],
      ["tickets[page]", "1"],
      ["tickets[sort]", "created_at"],
      ["tickets[direction]", "desc"],
    ]

    expect(request(base, {})).toEqual([])
  })

  it("leaves another list's parameters alone, blank ones included", () => {
    const base: Entries = [
      ["users[q]", ""],
      ["users[page]", "1"],
      ["tickets[q]", ""],
      ["users[role]", "agent"],
    ]

    expect(request(base, { "tickets[status]": ["open"] })).toEqual([
      ["users[q]", ""],
      ["users[page]", "1"],
      ["users[role]", "agent"],
      ["tickets[status]", "open"],
    ])
  })

  it("leaves an unknown top-level parameter alone under an empty key", () => {
    const base: Entries = [
      ["utm", ""],
      ["per_page", "25"],
      ["q", ""],
    ]

    expect(request(base, { status: ["open"] }, unprefixed)).toEqual([
      ["utm", ""],
      ["status", "open"],
    ])
  })

  it("gives one pair for each value of a checkbox group", () => {
    expect(request([], { "tickets[tags][]": ["bug", "billing"] })).toEqual([
      ["tickets[tags][]", "bug"],
      ["tickets[tags][]", "billing"],
    ])
  })

  it("drops the hash and leaves the base as it is", () => {
    const base = url([["tickets[q]", "fak"]], "#row-7")
    const href = base.href

    const result = requestUrl(base, new Map([["tickets[q]", ["order"]]]), tickets)

    expect(result.hash).toBe("")
    expect(result.pathname).toBe("/list")
    expect(base.href).toBe(href)
  })
})

describe("AC-12: a change of search, filter or per-page goes back to page 1", () => {
  const page3: Entries = [["tickets[page]", "3"]]

  it.each([
    ["a search", { "tickets[q]": ["fak"] }],
    ["a filter", { "tickets[status]": ["open"] }],
    ["a checkbox group", { "tickets[tags][]": ["bug"] }],
    ["a per-page change", { "tickets[per_page]": ["10"] }],
  ])("AC-12: resets the page after %s", (_, changes) => {
    for (const withPage of [changes, { ...changes, "tickets[page]": ["4"] }]) {
      const names = request(page3, withPage).map(([name]) => name)

      expect(names).not.toContain("tickets[page]")
    }
  })

  it("AC-12: keeps the page when only the sort changes", () => {
    const changes = { "tickets[sort]": ["title"], "tickets[direction]": ["asc"] }

    expect(request(page3, changes)).toContainEqual(["tickets[page]", "3"])
  })

  it("AC-12: takes the page when only the page changes", () => {
    expect(request(page3, { "tickets[page]": ["4"] })).toEqual([["tickets[page]", "4"]])
  })

  it("AC-12: keeps the page when the fields are unchanged", () => {
    const base: Entries = [...page3, ["tickets[q]", "fak"]]
    const changes = { "tickets[q]": ["fak"], "tickets[status]": [""], "tickets[per_page]": ["25"] }

    expect(request(base, changes)).toContainEqual(["tickets[page]", "3"])
  })

  it("AC-12: keeps the page when checkbox values come in another order", () => {
    const base: Entries = [...page3, ["tickets[tags][]", "bug"], ["tickets[tags][]", "billing"]]

    expect(request(base, { "tickets[tags][]": ["billing", "bug"] })).toContainEqual(["tickets[page]", "3"])
  })
})

describe("resetUrl", () => {
  function reset(base: Entries, fieldNames: string[], list = tickets): Entries {
    return [...resetUrl(url(base), fieldNames, list).searchParams]
  }

  it("removes only the parameters under the prefix", () => {
    const base: Entries = [
      ["tickets[q]", "fak"],
      ["users[q]", ""],
      ["tickets[unknown]", "x"],
      ["utm", "mail"],
      ["tickets[tags][]", "bug"],
      ["q", "top"],
    ]

    expect(reset(base, [])).toEqual([
      ["users[q]", ""],
      ["utm", "mail"],
      ["q", "top"],
    ])
  })

  it("removes fields, defaults and reserved names under an empty key", () => {
    const base: Entries = [
      ["status", "open"],
      ["state", "closed"],
      ["q", "fak"],
      ["page", "3"],
      ["per_page", "10"],
      ["sort", "title"],
      ["direction", "asc"],
      ["utm", "mail"],
      ["users[q]", "ania"],
    ]

    expect(reset(base, ["status"], unprefixed)).toEqual([
      ["utm", "mail"],
      ["users[q]", "ania"],
    ])
  })

  it("drops the hash and leaves the base as it is", () => {
    const base = url([["tickets[q]", "fak"]], "#row-7")
    const href = base.href

    expect(resetUrl(base, [], tickets).href).toBe("http://localhost/list")
    expect(base.href).toBe(href)
  })
})

describe("stateValues", () => {
  it("gives the values in the URL, without the empty ones", () => {
    const current = url([
      ["tickets[per_page]", "50"],
      ["tickets[tags][]", "bug"],
      ["tickets[tags][]", ""],
      ["tickets[tags][]", "billing"],
    ])

    expect(stateValues(current, "tickets[per_page]", tickets)).toEqual(["50"])
    expect(stateValues(current, "tickets[tags][]", tickets)).toEqual(["bug", "billing"])
  })

  it.each([
    ["an absent parameter", url([])],
    ["an empty parameter", url(["per_page", "page", "status"].map((name) => [`tickets[${name}]`, ""]))],
  ])("gives the default for %s, or nothing without one", (_, current) => {
    expect(stateValues(current, "tickets[per_page]", tickets)).toEqual(["25"])
    expect(stateValues(current, "tickets[page]", tickets)).toEqual(["1"])
    expect(stateValues(current, "tickets[status]", tickets)).toEqual([])
  })
})
