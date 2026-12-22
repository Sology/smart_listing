import type { Adapter } from "./adapter"

export class NoneAdapter implements Adapter {
  connect(): void {}

  disconnect(): void {}

  load(url: URL, { history }: Parameters<Adapter["load"]>[1]): Promise<void> {
    if (history === "replace") location.replace(url)
    else location.assign(url)
    const neverSettles = new Promise<void>(() => {})
    return neverSettles
  }
}
