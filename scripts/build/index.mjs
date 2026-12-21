// Builds the npm package into dist/: ESM bundles with esbuild, then .d.ts files with tsc.
import { execFileSync } from "node:child_process"
import { rmSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

import { build } from "esbuild"

const require = createRequire(import.meta.url)
const tsc = join(dirname(require.resolve("typescript/package.json")), "bin", "tsc")

rmSync("dist", { recursive: true, force: true })

await build({
  entryPoints: {
    index: "app/javascript/smart_listing/index.ts",
    stimulus: "app/javascript/smart_listing/stimulus.ts",
  },
  outdir: "dist",
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2020",
  external: ["@hotwired/turbo", "@hotwired/stimulus"],
  logLevel: "info",
})

execFileSync(
  process.execPath,
  [tsc, "-p", "tsconfig.build.json", "--emitDeclarationOnly"],
  { stdio: "inherit" },
)
