import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  migratePreservedAttachmentSnapshots,
  readPreservedAttachmentInventory,
  saveReceivedPreservation,
  savePreservedAttachmentSnapshots,
} from "../src/modules/preservedAttachmentInventory";

describe("preserved attachment inventory", () => {
  const preferences = new Map<string, unknown>();
  const savePrefFile = vi.fn();
  const preference = "extensions.test.preservedAttachmentInventory";

  beforeEach(() => {
    preferences.clear();
    savePrefFile.mockReset();
    (globalThis as any).addon = {
      data: { config: { prefsPrefix: "extensions.test" } },
    };
    (globalThis as any).Zotero = {
      Prefs: {
        get: (name: string) => preferences.get(name),
        set: (name: string, value: unknown) => preferences.set(name, value),
        clear: (name: string) => preferences.delete(name),
      },
    };
    (globalThis as any).Services = { prefs: { savePrefFile } };
  });

  it("durably retains distinct snapshots and ignores repeated snapshots", () => {
    const snapshot = {
      notePath: "lit/paper.md",
      itemkey: "ITEM",
      preservedCopies: [{ sourceKey: "OLD", sourcePath: "local-original" }],
    };
    savePreservedAttachmentSnapshots([snapshot]);
    savePreservedAttachmentSnapshots([
      snapshot,
      { ...snapshot, preservedKeys: ["OLD"] },
    ]);

    expect(readPreservedAttachmentInventory()).toEqual([
      snapshot,
      { ...snapshot, preservedKeys: ["OLD"] },
    ]);
    expect(savePrefFile).toHaveBeenCalledTimes(2);
  });

  it("rejects corrupt inventories and non-vault-relative note paths", () => {
    preferences.set(preference, "not json");
    expect(() => readPreservedAttachmentInventory()).toThrow(
      "Invalid preserved attachment inventory",
    );
    preferences.delete(preference);
    expect(() =>
      savePreservedAttachmentSnapshots([
        { notePath: "C:\\vault\\paper.md", preservedKeys: [] },
      ]),
    ).toThrow("Invalid preserved attachment snapshot");
    expect(() =>
      savePreservedAttachmentSnapshots([
        { notePath: "../paper.md", preservedKeys: [] },
      ]),
    ).toThrow("Invalid preserved attachment snapshot");
  });

  it("reports failed persistence and restores the previous preference", () => {
    const previous = JSON.stringify([
      { notePath: "lit/old.md", preservedKeys: ["OLD"] },
    ]);
    preferences.set(preference, previous);
    savePrefFile.mockImplementationOnce(() => {
      throw new Error("disk full");
    });

    expect(() =>
      savePreservedAttachmentSnapshots([
        { notePath: "lit/new.md", preservedKeys: ["NEW"] },
      ]),
    ).toThrow("Cannot persist the preserved attachment inventory: disk full");
    expect(preferences.get(preference)).toBe(previous);
  });

  it("persists and shares the inventory before asking Obsidian to remove properties", async () => {
    const snapshot = {
      notePath: "lit/paper.md",
      itemkey: "ITEM",
      preservedCopies: [{ sourcePath: "local-original" }],
    };
    const post = vi.fn(async (request: any) => {
      if (request.action === "collect-preserved-attachments")
        return { success: true, snapshots: [snapshot] };
      expect(readPreservedAttachmentInventory()).toEqual([snapshot]);
      if (request.action === "set-preserved-attachment-inventory")
        return { success: true };
      expect(request).toEqual({
        action: "remove-preserved-attachments",
        snapshots: [snapshot],
      });
      return { success: true, removed: 1 };
    });

    await expect(migratePreservedAttachmentSnapshots(post)).resolves.toBe(1);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("never removes properties if saving or sharing the inventory fails", async () => {
    const snapshot = { notePath: "lit/paper.md", preservedKeys: ["OLD"] };
    const post = vi.fn(async (request: any) =>
      request.action === "collect-preserved-attachments"
        ? { success: true, snapshots: [snapshot] }
        : { success: false },
    );
    savePrefFile.mockImplementationOnce(() => {
      throw new Error("disk full");
    });
    await expect(migratePreservedAttachmentSnapshots(post)).rejects.toThrow(
      "disk full",
    );
    expect(post).toHaveBeenCalledTimes(1);
    post.mockClear();
    await expect(migratePreservedAttachmentSnapshots(post)).rejects.toThrow(
      "Could not share",
    );
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("keeps the saved inventory when Obsidian rejects a changed note", async () => {
    const snapshot = { notePath: "lit/paper.md", preservedKeys: ["OLD"] };
    const post = vi.fn(async (request: any) => {
      if (request.action === "collect-preserved-attachments")
        return { success: true, snapshots: [snapshot] };
      if (request.action === "set-preserved-attachment-inventory")
        return { success: true };
      return { success: false, removed: 0 };
    });
    await expect(migratePreservedAttachmentSnapshots(post)).rejects.toThrow(
      "Could not remove all",
    );
    expect(readPreservedAttachmentInventory()).toEqual([snapshot]);
  });

  it("persists a completed move before sharing it and rejects a different identity", async () => {
    const snapshot = {
      notePath: "lit/paper.md",
      itemkey: "ITEM",
      libraryURI: "library",
      preservedCopies: [{ sourcePath: "local-original" }],
    };
    const post = vi.fn(async () => {
      expect(readPreservedAttachmentInventory()).toEqual([snapshot]);
      return { success: true };
    });
    await expect(
      saveReceivedPreservation(snapshot, "OTHER", "library", post),
    ).rejects.toThrow("invalid attachment preservation data");
    expect(post).not.toHaveBeenCalled();
    await saveReceivedPreservation(snapshot, "ITEM", "library", post);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
