type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const BUTTON_TYPES = ["submit", "button", "reset", "image"]
const CHECKABLE_TYPES = ["checkbox", "radio"]

export function readFields(root: HTMLElement): Map<string, string[]> {
  const fields = new Map<string, string[]>()
  for (const control of root.querySelectorAll("[data-smart-listing-control][name]")) {
    if (!isField(control) || control.closest("[data-smart-listing]") !== root) continue
    if (control.matches(":disabled")) continue
    fields.set(control.name, [...(fields.get(control.name) ?? []), ...valuesOf(control)])
  }
  return fields
}

function isField(control: Element): control is Field {
  if (control instanceof HTMLInputElement) return !BUTTON_TYPES.includes(control.type)
  return control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement
}

function valuesOf(control: Field): string[] {
  if (control instanceof HTMLInputElement && CHECKABLE_TYPES.includes(control.type)) {
    return control.checked ? [control.value] : []
  }
  if (control instanceof HTMLSelectElement && control.multiple) {
    return Array.from(control.selectedOptions, (option) => option.value)
  }
  return [control.value]
}
