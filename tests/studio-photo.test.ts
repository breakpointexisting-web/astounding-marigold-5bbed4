import { afterEach, describe, expect, it, vi } from "vitest";
import { observeStudioPhoto } from "@/components/cockpit/studio-photo";

function fixture() {
  let dark = false;
  let trigger = () => {};
  const pending: { resolve: () => void; reject: () => void }[] = [];
  const attrs = new Set<string>();
  const node = {
    dataset: {} as Record<string, string>,
    toggleAttribute: (name: string, force: boolean) => force ? attrs.add(name) : attrs.delete(name),
    setAttribute: (name: string) => attrs.add(name),
    removeAttribute: (name: string) => { attrs.delete(name); if (name === "data-base") delete node.dataset.base; },
  };
  class Observer {
    constructor(callback: () => void) { trigger = callback; }
    observe() {}
    disconnect() {}
  }
  class ImageMock {
    srcset = "";
    decode() { return new Promise<void>((resolve, reject) => pending.push({ resolve, reject })); }
  }
  vi.stubGlobal("MutationObserver", Observer);
  vi.stubGlobal("Image", ImageMock);
  const stop = observeStudioPhoto(node as unknown as HTMLElement, { matches: () => dark } as unknown as HTMLElement);
  return { node, attrs, pending, stop, theme(value: boolean) { dark = value; trigger(); } };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
afterEach(() => vi.unstubAllGlobals());

describe("showroom theme photo lifecycle", () => {
  it("falls back to the chosen theme after decode failure and can switch again", async () => {
    const f = fixture();
    f.theme(true);
    expect(f.attrs.has("data-alternate")).toBe(true);
    f.pending[0].reject();
    await flush();
    expect(f.node.dataset.base).toBe("night");
    expect(f.attrs.has("data-alternate")).toBe(false);
    f.theme(false);
    expect(f.pending).toHaveLength(2);
    f.pending[1].resolve();
    await flush();
    expect(f.attrs.has("data-ready")).toBe(true);
    expect(f.attrs.has("data-alternate")).toBe(true);
  });

  it("keeps a decoded alternate ready after a rapid reversal", async () => {
    const f = fixture();
    f.theme(true);
    f.theme(false);
    f.pending[0].resolve();
    await flush();
    expect(f.node.dataset.base).toBe("day");
    expect(f.attrs.has("data-alternate")).toBe(false);
    expect(f.attrs.has("data-ready")).toBe(true);
    f.theme(true);
    expect(f.pending).toHaveLength(1);
    expect(f.attrs.has("data-alternate")).toBe(true);
  });

  it("does not replace the current photo after a rapid reversal or unmount", async () => {
    const f = fixture();
    f.theme(true);
    f.theme(false);
    f.pending[0].reject();
    await flush();
    expect(f.node.dataset.base).toBe("day");
    f.theme(true);
    expect(f.pending).toHaveLength(2);
    f.stop();
    f.pending[1].resolve();
    await flush();
    expect(f.node.dataset.base).toBeUndefined();
    expect(f.attrs.has("data-ready")).toBe(false);
  });
});
