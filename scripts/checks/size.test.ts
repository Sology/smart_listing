// @vitest-environment node
import { randomBytes } from "node:crypto"

import { describe, expect, it } from "vitest"

import { runCheck, useTmpDir } from "./support"

const tmp = useTmpDir()

describe("checks/size.mjs (5 kB core budget)", () => {
  it("passes on the real core", () => {
    const result = runCheck("size.mjs")
    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/core: \d+ B min, \d+ B min\+gzip, budget 5000 B/)
  })

  it("fails on an entry over the budget", () => {
    const incompressible20kB = randomBytes(15_000).toString("base64")
    const entry = tmp.write("big.ts", `export const BLOB = ${JSON.stringify(incompressible20kB)}\n`)
    expect(runCheck("size.mjs", ["--entry", entry]).status).toBe(1)
  })
})
