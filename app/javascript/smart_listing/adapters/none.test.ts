import { afterEach, describe, expect, it, vi } from "vitest"

import { NoneAdapter } from "./none"

const url = new URL("http://localhost/?tickets[page]=2")
const { signal } = new AbortController()

afterEach(() => {
  vi.restoreAllMocks()
})

describe("NoneAdapter", () => {
  it("leaves the page with location.assign for advance", () => {
    const assign = vi.spyOn(location, "assign").mockImplementation(() => {})
    const replace = vi.spyOn(location, "replace").mockImplementation(() => {})

    void new NoneAdapter().load(url, { history: "advance", signal })

    expect(assign.mock.calls).toEqual([[url]])
    expect(replace).not.toHaveBeenCalled()
  })

  it("leaves the page with location.replace for replace", () => {
    const assign = vi.spyOn(location, "assign").mockImplementation(() => {})
    const replace = vi.spyOn(location, "replace").mockImplementation(() => {})

    void new NoneAdapter().load(url, { history: "replace", signal })

    expect(replace.mock.calls).toEqual([[url]])
    expect(assign).not.toHaveBeenCalled()
  })
})
