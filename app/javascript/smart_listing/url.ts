const SORTING = ["sort", "direction"]
const RESERVED = ["q", "page", "per_page", ...SORTING]

export interface ListParams {
  key: string
  defaults: URLSearchParams
}

export interface Sorting {
  column: string
  direction: string
}

export function paramName(key: string, name: string): string {
  return key ? name.replace(/^[^[]*/, `${key}[$&]`) : name
}

export function sorting(url: URL, { key, defaults }: ListParams): Sorting | undefined {
  const current = (name: string): string | undefined =>
    valuesOrFallback(url.searchParams.getAll(paramName(key, name)), defaults.getAll(name))[0]
  const column = current("sort")
  return column ? { column, direction: current("direction") ?? "asc" } : undefined
}

export function requestUrl(base: URL, changes: Map<string, string[]>, { key, defaults }: ListParams): URL {
  const pageName = paramName(key, "page")
  const sortNames = SORTING.map((name) => paramName(key, name))

  const fallbacks = new URLSearchParams()
  for (const [name, value] of defaults) fallbacks.append(paramName(key, name), value)
  fallbacks.set(pageName, "1")

  const effective = (name: string, values: string[]): string[] => valuesOrFallback(values, fallbacks.getAll(name))
  const isDefault = (name: string, params: URLSearchParams): boolean =>
    sameValues(effective(name, params.getAll(name)), fallbacks.getAll(name))

  const url = new URL(base)
  // WHY: location.assign to the same URL with a hash only scrolls
  url.hash = ""

  let resetsPage = false
  for (const [name, values] of changes) {
    if (name !== pageName && !sortNames.includes(name)) {
      resetsPage ||= !sameValues(effective(name, values), effective(name, url.searchParams.getAll(name)))
    }
    url.searchParams.delete(name)
    for (const value of values) url.searchParams.append(name, value)
  }
  if (resetsPage) url.searchParams.delete(pageName)

  const namesUnderEmptyKey = new Set([...changes.keys(), ...defaults.keys(), ...RESERVED])
  const isOwn = (name: string): boolean => (key ? name.startsWith(`${key}[`) : namesUnderEmptyKey.has(name))
  const sortingIsDefault = sortNames.every((name) => isDefault(name, url.searchParams))
  const kept = [...url.searchParams].filter(([name, value]) => {
    if (!isOwn(name)) return true
    if (value === "") return false
    return !(sortNames.includes(name) ? sortingIsDefault : isDefault(name, url.searchParams))
  })
  url.search = new URLSearchParams(kept).toString()

  return url
}

function valuesOrFallback(values: string[], fallback: string[]): string[] {
  const present = values.filter((value) => value !== "")
  return present.length > 0 ? present : fallback
}

function sameValues(values: string[], others: string[]): boolean {
  return JSON.stringify([...values].sort()) === JSON.stringify([...others].sort())
}
