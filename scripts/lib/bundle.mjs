export const PEERS = ["@hotwired/turbo", "@hotwired/stimulus"]

export const CORE_ENTRY = "app/javascript/smart_listing/index.ts"

export const bundleOptions = {
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2020",
  external: PEERS,
}
