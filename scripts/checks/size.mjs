// CI gate for decision 0012: the core is at most 5 kB minified and gzipped.
// Usage: node scripts/checks/size.mjs [--entry <path>]
import { appendFileSync } from "node:fs"
import { gzipSync } from "node:zlib"

import { build } from "esbuild"

import { bundleOptions, CORE_ENTRY } from "../lib/bundle.mjs"

// "5 kB" read as SI (5000 bytes), the stricter reading.
const BUDGET_BYTES = 5000

const entryFlag = process.argv.indexOf("--entry")
const entry = entryFlag === -1 ? CORE_ENTRY : process.argv[entryFlag + 1]

const result = await build({ ...bundleOptions, entryPoints: [entry], write: false })

const code = result.outputFiles[0].contents
const gzipped = gzipSync(code, { level: 9 }).length
const line = `core: ${code.length} B min, ${gzipped} B min+gzip, budget ${BUDGET_BYTES} B`

console.log(line)
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`)
}

if (gzipped > BUDGET_BYTES) {
  console.error(`Over the size budget by ${gzipped - BUDGET_BYTES} B (decision 0012).`)
  process.exit(1)
}
