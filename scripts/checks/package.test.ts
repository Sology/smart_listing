// @vitest-environment node
import { describe, expect, it } from "vitest"

import { runCheck, useTmpDir } from "./support"

const tmp = useTmpDir()
const peers = { "@hotwired/turbo": ">=8.0.10", "@hotwired/stimulus": "^3.2.0" }

describe("checks/package.mjs (AC-38)", () => {
  it("passes on the repo's package.json", () => {
    const result = runCheck("package.mjs")
    expect(result.stderr).toBe("")
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("AC-38: no dependencies; peers @hotwired/turbo, @hotwired/stimulus")
  })

  it("fails when the manifest has runtime dependencies", () => {
    const path = tmp.write(
      "with-deps.json",
      JSON.stringify({ dependencies: { x: "1" }, peerDependencies: peers }),
    )
    expect(runCheck("package.mjs", [path]).status).toBe(1)
  })

  it("fails when the Stimulus peer is missing", () => {
    const path = tmp.write(
      "no-stimulus.json",
      JSON.stringify({ peerDependencies: { "@hotwired/turbo": ">=8.0.10" } }),
    )
    expect(runCheck("package.mjs", [path]).status).toBe(1)
  })
})
