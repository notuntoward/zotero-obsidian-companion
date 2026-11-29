import { afterEach, describe, expect, it, vi } from "vitest";

describe("Zotero change monitor", () => {
  afterEach(async () => {
    const { stopCollectionChangeMonitor } =
      await import("../src/modules/collectionChangeMonitor");
    stopCollectionChangeMonitor();
    vi.useRealTimers();
  });

  it("coalesces membership, rename, and deletion events into one rescan", async () => {
    vi.useFakeTimers();
    let notify: (
      event: string,
      type: string,
      ids?: number[],
    ) => void = () => {};
    const registerObserver = vi.fn((observer: { notify: typeof notify }) => {
      notify = observer.notify;
      return "observer-id";
    });
    const unregisterObserver = vi.fn();
    (globalThis as any).Zotero = {
      Notifier: {
        registerObserver,
        unregisterObserver,
      },
    };
    const onChange = vi.fn();
    const { startCollectionChangeMonitor } =
      await import("../src/modules/collectionChangeMonitor");

    startCollectionChangeMonitor(onChange);
    expect(registerObserver).toHaveBeenCalledWith(
      expect.anything(),
      ["collection", "collection-item", "item"],
      "zotero-obsidian-changes",
    );
    notify("add", "collection-item");
    await vi.advanceTimersByTimeAsync(10);
    notify("modify", "collection");
    await vi.advanceTimersByTimeAsync(10);
    notify("modify", "item", [4, 5]);
    await vi.advanceTimersByTimeAsync(10);
    notify("modify", "item", [5, 6]);
    await vi.advanceTimersByTimeAsync(10);
    notify("delete", "collection");
    await vi.advanceTimersByTimeAsync(99);

    expect(onChange).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([4, 5, 6]);
  });

  it("ignores unrelated events and cancels pending work on shutdown", async () => {
    vi.useFakeTimers();
    let notify: (event: string, type: string) => void = () => {};
    const unregisterObserver = vi.fn();
    (globalThis as any).Zotero = {
      Notifier: {
        registerObserver: vi.fn((observer: { notify: typeof notify }) => {
          notify = observer.notify;
          return "observer-id";
        }),
        unregisterObserver,
      },
    };
    const onChange = vi.fn();
    const { startCollectionChangeMonitor, stopCollectionChangeMonitor } =
      await import("../src/modules/collectionChangeMonitor");

    startCollectionChangeMonitor(onChange);
    notify("modify", "search");
    notify("modify", "collection");
    stopCollectionChangeMonitor();
    await vi.advanceTimersByTimeAsync(1500);

    expect(onChange).not.toHaveBeenCalled();
    expect(unregisterObserver).toHaveBeenCalledWith("observer-id");
  });
});
