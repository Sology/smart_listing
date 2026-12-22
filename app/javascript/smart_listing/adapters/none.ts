import type { Adapter } from "./adapter"

// Every load leaves the page, so its promise never settles (decision 0020).
export class NoneAdapter implements Adapter {
  connect(): void {}

  disconnect(): void {}

  load(url: URL, { history }: Parameters<Adapter["load"]>[1]): Promise<void> {
    if (history === "replace") location.replace(url)
    else location.assign(url)
    return new Promise(() => {})
  }
}
