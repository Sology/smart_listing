const SORTING = ["sort", "direction"]
const RESERVED = ["q", "page", "per_page", ...SORTING]

export interface ListParams {
  key: string
  defaults: URLSearchParams
}

export function paramName(key: string, name: string): string {
  return key ? name.replace(/^[^[]*/, `${key}[$&]`) : name
}

export function requestUrl(base: URL, changes: Map<string, string[]>, { key, defaults }: ListParams): URL {
  const pageName = paramName(key, "page")
  const sorting = SORTING.map((name) => paramName(key, name))

  const fallbacks = new URLSearchParams()
  for (const [name, value] of defaults) fallbacks.append(paramName(key, name), value)
  fallbacks.set(pageName, "1")

  const effective = (name: string, values: string[]): string[] => {
    const present = values.filter((value) => value !== "")
    return present.length > 0 ? present : fallbacks.getAll(name)
  }
  const isDefault = (name: string, params: URLSearchParams): boolean =>
    sameValues(effective(name, params.getAll(name)), fallbacks.getAll(name))

  const url = new URL(base)
  // WHY: location.assign to the same URL with a hash only scrolls
  url.hash = ""

  let resetsPage = false
  for (const [name, values] of changes) {
    if (name !== pageName && !sorting.includes(name)) {
      resetsPage ||= !sameValues(effective(name, values), effective(name, url.searchParams.getAll(name)))
    }
    url.searchParams.delete(name)
    for (const value of values) url.searchParams.append(name, value)
  }
  if (resetsPage) url.searchParams.delete(pageName)

  const namesUnderEmptyKey = new Set([...changes.keys(), ...defaults.keys(), ...RESERVED])
  const isOwn = (name: string): boolean => (key ? name.startsWith(`${key}[`) : namesUnderEmptyKey.has(name))
  const sortingIsDefault = sorting.every((name) => isDefault(name, url.searchParams))
  const kept = [...url.searchParams].filter(([name, value]) => {
    if (!isOwn(name)) return true
    if (value === "") return false
    return !(sorting.includes(name) ? sortingIsDefault : isDefault(name, url.searchParams))
  })
  url.search = new URLSearchParams(kept).toString()

  return url
}

function sameValues(values: string[], others: string[]): boolean {
  return JSON.stringify([...values].sort()) === JSON.stringify([...others].sort())
}
