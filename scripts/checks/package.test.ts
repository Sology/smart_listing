// @vitest-environment node
import { readFileSync } from "node:fs"

import { build } from "esbuild"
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

describe("package.json in a bundler", () => {
  it('keeps a bare import "smart_listing": the core starts on import (decision 0019)', async () => {
    tmp.write("node_modules/smart_listing/package.json", readFileSync("package.json", "utf8"))
    tmp.write("node_modules/smart_listing/dist/index.js", `console.log("core started")\n`)
    const entry = tmp.write("app.js", `import "smart_listing"\n`)

    const result = await build({ entryPoints: [entry], bundle: true, format: "esm", write: false, logLevel: "silent" })

    expect(result.outputFiles[0]?.text).toContain("core started")
  })
})
