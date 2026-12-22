import { Turbo } from "@hotwired/turbo-rails"

const ROOT = '[data-smart-listing-adapter="frame"]'
const SEARCH_DELAY_MS = 300
const pendingSearches = new WeakMap()

const prefixOf = (root) => `${root.dataset.smartListing}[`

const ownParams = (root, url) => [...new URL(url).searchParams].filter(([name]) => name.startsWith(prefixOf(root)))

function urlWith(root, params) {
  const url = new URL(location.href)
  const others = [...url.searchParams].filter(([name]) => !name.startsWith(prefixOf(root)))
  url.search = new URLSearchParams([...others, ...params])
  return url
}

function urlFromForm(root, form) {
  const prefix = prefixOf(root)
  const defaults = new URLSearchParams(root.dataset.smartListingDefaults)
  const sorting = ownParams(root, location.href)
    .filter(([name]) => name === `${prefix}sort]` || name === `${prefix}direction]`)
  const fields = [...form.elements]
    .filter((field) => field.dataset.smartListingControl)
    .filter((field) => !["checkbox", "radio"].includes(field.type) || field.checked)
    .filter((field) => field.value !== "" && field.value !== defaults.get(field.name.slice(prefix.length, -1)))
    .map((field) => [field.name, field.value])
  return urlWith(root, [...fields, ...sorting])
}

const cancelSearch = (root) => clearTimeout(pendingSearches.get(root))

const load = (root, url, action) => Turbo.visit(url, { frame: `${root.dataset.smartListing}_results`, action })

function loadFromForm(root, form) {
  cancelSearch(root)
  load(root, urlFromForm(root, form), "advance")
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-smart-listing-control]")
  const root = link?.closest(ROOT)
  if (!root || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

  const control = link.dataset.smartListingControl
  if (control === "page" || control === "sort") {
    event.preventDefault()
    load(root, urlWith(root, ownParams(root, link.href)), "advance")
  } else if (control === "reset") {
    event.preventDefault()
    cancelSearch(root)
    Turbo.visit(urlWith(root, []))
  }
})

document.addEventListener("change", ({ target }) => {
  const root = target.closest(ROOT)
  if (root && ["filter", "per-page"].includes(target.dataset.smartListingControl)) loadFromForm(root, target.form)
})

// WHY: Turbo's frame submit listener on <html> stops propagation; only a capture listener runs first.
document.addEventListener("submit", (event) => {
  const root = event.target.closest(ROOT)
  if (!root || !event.target.matches("[data-smart-listing-controls]")) return

  event.preventDefault()
  loadFromForm(root, event.target)
}, true)

document.addEventListener("input", ({ target }) => {
  const root = target.closest(ROOT)
  if (!root || target.dataset.smartListingControl !== "search") return

  cancelSearch(root)
  pendingSearches.set(root, setTimeout(() => {
    if (root.isConnected) load(root, urlFromForm(root, target.form), "replace")
  }, SEARCH_DELAY_MS))
})
