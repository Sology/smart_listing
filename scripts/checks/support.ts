import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { afterAll } from "vitest"

export function runCheck(script: string, args: string[] = []) {
  return spawnSync(process.execPath, [join("scripts", "checks", script), ...args], {
    encoding: "utf8",
    env: { ...process.env, GITHUB_STEP_SUMMARY: "" },
  })
}

export function useTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "smart-listing-checks-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  return {
    write(name: string, content: string): string {
      const path = join(dir, name)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, content)
      return path
    },
  }
}
