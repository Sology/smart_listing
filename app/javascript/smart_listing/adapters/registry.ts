import type { AdapterClass } from "./adapter"

const adapters = new Map<string, AdapterClass>()
let registrationListener = (): void => {}

export function registerAdapter(name: string, adapterClass: AdapterClass): void {
  adapters.set(name, adapterClass)
  registrationListener()
}

export function adapterFor(name: string): AdapterClass | undefined {
  return adapters.get(name)
}

export function setRegistrationListener(listener: () => void): void {
  registrationListener = listener
}
