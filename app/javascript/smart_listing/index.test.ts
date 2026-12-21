import { describe, expect, it } from "vitest"

import { VERSION } from "./index"

describe("smart_listing core entry", () => {
  it("exports the package version", () => {
    expect(typeof VERSION).toBe("string")
    expect(VERSION.length).toBeGreaterThan(0)
  })

  it("runs in a DOM environment (happy-dom)", () => {
    const div = document.createElement("div")
    div.textContent = "list"
    expect(div.tagName).toBe("DIV")
    expect(div.textContent).toBe("list")
  })
})
