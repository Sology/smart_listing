import type { Adapter } from "./adapters/adapter"

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const BUTTON_TYPES = ["submit", "button", "reset", "image"]
const CHECKABLE_TYPES = ["checkbox", "radio"]

export interface Policy {
  history: Parameters<Adapter["load"]>[1]["history"]
  debounce: number
}

const DEFAULT_POLICY: Policy = { history: "advance", debounce: 0 }
const POLICIES = new Map<string | null, Policy>([["search", { history: "replace", debounce: 300 }]])

export function controlPolicy(control: Element): Policy {
  const { history, debounce } = POLICIES.get(control.getAttribute("data-smart-listing-control")) ?? DEFAULT_POLICY
  const ownHistory = control.getAttribute("data-smart-listing-history")
  const ownDebounce = Number(control.getAttribute("data-smart-listing-debounce")?.trim() || NaN)
  return {
    history: ownHistory === "advance" || ownHistory === "replace" ? ownHistory : history,
    debounce: Number.isFinite(ownDebounce) && ownDebounce >= 0 ? ownDebounce : debounce,
  }
}

export function readFields(root: HTMLElement): Map<string, string[]> {
  const fields = new Map<string, string[]>()
  for (const field of fieldsOf(root)) {
    fields.set(field.name, [...(fields.get(field.name) ?? []), ...valuesOf(field)])
  }
  return fields
}

export function writeFields(root: HTMLElement, valuesFor: (name: string) => string[]): void {
  const writtenByName = new Map<string, number>()
  for (const field of fieldsOf(root)) {
    const values = valuesFor(field.name)
    if (field instanceof HTMLInputElement && CHECKABLE_TYPES.includes(field.type)) {
      const isEmptyChoice = field.type === "radio" && values.length === 0 && field.value === ""
      field.checked = isEmptyChoice || values.includes(field.value)
    } else if (field instanceof HTMLSelectElement && field.multiple) {
      for (const option of field.options) option.selected = values.includes(option.value)
    } else {
      const position = writtenByName.get(field.name) ?? 0
      writtenByName.set(field.name, position + 1)
      field.value = values[position] ?? ""
      if (field instanceof HTMLSelectElement && field.selectedIndex < 0) field.selectedIndex = 0
    }
  }
}

function fieldsOf(root: HTMLElement): Field[] {
  return Array.from(root.querySelectorAll("[data-smart-listing-control][name]"))
    .filter(isField)
    .filter((field) => field.closest("[data-smart-listing]") === root && !field.matches(":disabled"))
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
