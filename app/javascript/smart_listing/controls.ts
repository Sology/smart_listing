import type { Sorting } from "./url"

const BUTTON_TYPES = ["submit", "button", "reset", "image"]
const CHECKABLE_TYPES = ["checkbox", "radio"]

export function readFields(root: HTMLElement): Map<string, string[]> {
  const fields = new Map<string, string[]>()
  for (const control of root.querySelectorAll("[data-smart-listing-control][name]")) {
    if (control.closest("[data-smart-listing]") !== root || isDisabled(control)) continue
    const values = valuesOf(control)
    if (!values) continue
    const name = control.getAttribute("name")!
    fields.set(name, [...(fields.get(name) ?? []), ...values])
  }
  return fields
}

export function markSorted(root: HTMLElement, sorting: Sorting | undefined): void {
  if (!sorting) return

  const headers = new Map<Element, boolean>()
  for (const control of root.querySelectorAll('[data-smart-listing-control="sort"][data-smart-listing-sort]')) {
    const header = control.closest('th, [role="columnheader"]')
    if (!header || control.closest("[data-smart-listing]") !== root) continue
    const sorted = control.getAttribute("data-smart-listing-sort") === sorting.column
    headers.set(header, sorted || headers.get(header) === true)
  }

  const direction = sorting.direction === "desc" ? "descending" : "ascending"
  for (const [header, sorted] of headers) {
    if (sorted) header.setAttribute("aria-sort", direction)
    else header.removeAttribute("aria-sort")
  }
}

function isDisabled(control: Element): boolean {
  // WHY: :disabled does not match an unregistered element that has the attribute
  return control.matches(":disabled, [disabled]")
}

function valuesOf(control: Element): string[] | null {
  if (control instanceof HTMLInputElement) {
    if (BUTTON_TYPES.includes(control.type)) return null
    if (CHECKABLE_TYPES.includes(control.type) && !control.checked) return []
    return [control.value]
  }
  if (control instanceof HTMLSelectElement && control.multiple) {
    return Array.from(control.selectedOptions, (option) => option.value)
  }
  if (control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) return [control.value]
  if (control instanceof HTMLAnchorElement || control instanceof HTMLButtonElement) return null
  return customValuesOf(control)
}

function customValuesOf(element: Element): string[] | null {
  const { value } = element as Element & { value?: unknown }
  if (typeof value === "string") return [value]
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value
  const attribute = element.getAttribute("value")
  return attribute === null ? null : [attribute]
}
