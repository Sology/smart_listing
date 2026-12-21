// CI gate for AC-38: no runtime dependencies; Turbo and Stimulus are peer dependencies.
// Usage: node scripts/check-package.mjs [path/to/package.json]
import { readFileSync } from "node:fs"

const PEERS = ["@hotwired/turbo", "@hotwired/stimulus"]

const path = process.argv[2] ?? "package.json"
const manifest = JSON.parse(readFileSync(path, "utf8"))
const errors = []

if (manifest.dependencies && Object.keys(manifest.dependencies).length > 0) {
  errors.push(`dependencies must be empty, found: ${Object.keys(manifest.dependencies).join(", ")}`)
}
for (const peer of PEERS) {
  if (!manifest.peerDependencies?.[peer]) errors.push(`peerDependencies lacks ${peer}`)
}

if (errors.length > 0) {
  for (const error of errors) console.error(`AC-38: ${error}`)
  process.exit(1)
}

console.log(`AC-38: no dependencies; peers ${PEERS.join(", ")}`)
