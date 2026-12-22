import type { Listing } from "../listing"

// The public adapter contract (decision 0020).
export interface Adapter {
  connect(listing: Listing): void
  disconnect(): void
  load(url: URL, options: { history: "advance" | "replace"; signal: AbortSignal }): Promise<void>
}

export type AdapterClass = new () => Adapter
