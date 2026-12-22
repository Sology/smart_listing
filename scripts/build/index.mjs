import { execFileSync } from "node:child_process"
import { rmSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

import { build } from "esbuild"

import { bundleOptions, CORE_ENTRY } from "../lib/bundle.mjs"

const require = createRequire(import.meta.url)
const tsc = join(dirname(require.resolve("typescript/package.json")), "bin", "tsc")

// WHY: 1.x smart_listing.coffee.erb already compiles to smart_listing.js
const COMMITTED_IMPORTMAP_FILE = "app/assets/javascripts/smart_listing.esm.js"

rmSync("dist", { recursive: true, force: true })

await build({
  ...bundleOptions,
  entryPoints: {
    index: CORE_ENTRY,
    stimulus: "app/javascript/smart_listing/stimulus.ts",
  },
  outdir: "dist",
  logLevel: "info",
})

await build({
  ...bundleOptions,
  entryPoints: [CORE_ENTRY],
  outfile: COMMITTED_IMPORTMAP_FILE,
  logLevel: "info",
})

execFileSync(
  process.execPath,
  [tsc, "-p", "tsconfig.build.json", "--emitDeclarationOnly"],
  { stdio: "inherit" },
)
