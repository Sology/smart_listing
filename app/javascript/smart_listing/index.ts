// The core has no runtime dependencies: it never imports Turbo or Stimulus (spec §11).

import { NoneAdapter } from "./adapters/none"
import { registerAdapter } from "./adapters/registry"
import { get, start } from "./discovery"

export type { Adapter, AdapterClass } from "./adapters/adapter"
export type { Listing } from "./listing"

export const VERSION = "2.0.0-alpha.0"

export const SmartListing = { get, registerAdapter }

registerAdapter("none", NoneAdapter)
start()
