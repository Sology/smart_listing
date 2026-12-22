import type { AdapterClass } from "./adapter"

const adapters = new Map<string, AdapterClass>()
let registered = (): void => {}

export function registerAdapter(name: string, adapterClass: AdapterClass): void {
  adapters.set(name, adapterClass)
  registered()
}

export function adapterFor(name: string): AdapterClass | undefined {
  return adapters.get(name)
}

// One subscriber, discovery: the registry does not import it.
export function onRegister(callback: () => void): void {
  registered = callback
}
