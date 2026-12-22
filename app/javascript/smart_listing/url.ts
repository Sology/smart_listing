const SORTING = ["sort", "direction"]
const RESERVED = ["q", "page", "per_page", ...SORTING]

export interface ListParams {
  key: string
  defaults: URLSearchParams
}

export function paramName(key: string, name: string): string {
  return key ? name.replace(/^[^[]*/, `${key}[$&]`) : name
}

export function requestUrl(base: URL, changes: Map<string, string[]>, params: ListParams): URL {
  const { key } = params
  const pageName = paramName(key, "page")
  const sorting = SORTING.map((name) => paramName(key, name))

  const fallbacks = fallbackValues(params)
  const effective = (name: string, values: string[]): string[] => effectiveValues(name, values, fallbacks)
  const isDefault = (name: string, search: URLSearchParams): boolean =>
    sameValues(effective(name, search.getAll(name)), fallbacks.getAll(name))

  const url = withoutHash(base)

  let resetsPage = false
  for (const [name, values] of changes) {
    if (name !== pageName && !sorting.includes(name)) {
      resetsPage ||= !sameValues(effective(name, values), effective(name, url.searchParams.getAll(name)))
    }
    url.searchParams.delete(name)
    for (const value of values) url.searchParams.append(name, value)
  }
  if (resetsPage) url.searchParams.delete(pageName)

  const isOwn = ownNames(changes.keys(), params)
  const sortingIsDefault = sorting.every((name) => isDefault(name, url.searchParams))
  return keepParams(url, (name, value) => {
    if (!isOwn(name)) return true
    if (value === "") return false
    return !(sorting.includes(name) ? sortingIsDefault : isDefault(name, url.searchParams))
  })
}

export function resetUrl(base: URL, fieldNames: Iterable<string>, params: ListParams): URL {
  const isOwn = ownNames(fieldNames, params)
  return keepParams(withoutHash(base), (name) => !isOwn(name))
}

export function stateValues(url: URL, name: string, params: ListParams): string[] {
  return effectiveValues(name, url.searchParams.getAll(name), fallbackValues(params))
}

function effectiveValues(name: string, values: string[], fallbacks: URLSearchParams): string[] {
  const present = values.filter((value) => value !== "")
  return present.length > 0 ? present : fallbacks.getAll(name)
}

function fallbackValues({ key, defaults }: ListParams): URLSearchParams {
  const fallbacks = new URLSearchParams()
  for (const [name, value] of defaults) fallbacks.append(paramName(key, name), value)
  fallbacks.set(paramName(key, "page"), "1")
  return fallbacks
}

function ownNames(fieldNames: Iterable<string>, { key, defaults }: ListParams): (name: string) => boolean {
  const namesUnderEmptyKey = new Set([...fieldNames, ...defaults.keys(), ...RESERVED])
  return (name) => (key ? name.startsWith(`${key}[`) : namesUnderEmptyKey.has(name))
}

function withoutHash(base: URL): URL {
  const url = new URL(base)
  // WHY: location.assign to the same URL with a hash only scrolls
  url.hash = ""
  return url
}

function keepParams(url: URL, keeps: (name: string, value: string) => boolean): URL {
  const kept = [...url.searchParams].filter(([name, value]) => keeps(name, value))
  url.search = new URLSearchParams(kept).toString()
  return url
}

function sameValues(values: string[], others: string[]): boolean {
  return JSON.stringify([...values].sort()) === JSON.stringify([...others].sort())
}
