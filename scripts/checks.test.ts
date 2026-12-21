// @vitest-environment node
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterAll, describe, expect, it } from "vitest"

const tmp = mkdtempSync(join(tmpdir(), "smart-listing-checks-"))

afterAll(() => rmSync(tmp, { recursive: true, force: true }))

function run(script: string, args: string[] = []) {
  return spawnSync(process.execPath, [join("scripts", script), ...args], {
    encoding: "utf8",
    env: { ...process.env, GITHUB_STEP_SUMMARY: "" },
  })
}

function writeManifest(name: string, manifest: object): string {
  const path = join(tmp, name)
  writeFileSync(path, JSON.stringify(manifest))
  return path
}

const peers = { "@hotwired/turbo": ">=8.0.10", "@hotwired/stimulus": "^3.2.0" }

describe("check-package.mjs (AC-38)", () => {
  it("passes on the repo's package.json", () => {
    const result = run("check-package.mjs")
    expect(result.stderr).toBe("")
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("AC-38: no dependencies; peers @hotwired/turbo, @hotwired/stimulus")
  })

  it("fails when the manifest has runtime dependencies", () => {
    const path = writeManifest("with-deps.json", { dependencies: { x: "1" }, peerDependencies: peers })
    expect(run("check-package.mjs", [path]).status).toBe(1)
  })

  it("fails when the Stimulus peer is missing", () => {
    const path = writeManifest("no-stimulus.json", {
      peerDependencies: { "@hotwired/turbo": ">=8.0.10" },
    })
    expect(run("check-package.mjs", [path]).status).toBe(1)
  })
})

describe("check-size.mjs (5 kB core budget)", () => {
  it("passes on the real core", () => {
    const result = run("check-size.mjs")
    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/core: \d+ B min, \d+ B min\+gzip, budget 5000 B/)
  })

  it("fails on an entry over the budget", () => {
    const entry = join(tmp, "big.ts")
    const blob = randomBytes(15_000).toString("base64") // 20 000 incompressible characters
    writeFileSync(entry, `export const BLOB = ${JSON.stringify(blob)}\n`)
    const result = run("check-size.mjs", ["--entry", entry])
    expect(result.status).toBe(1)
  })
})
