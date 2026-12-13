import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachmentChanges,
  saveAttachmentBaseline,
} from "../src/modules/attachmentHistory";

const old = {
  title: "Title",
  itemkey: "ITEM",
  libraryURI: "library",
  citekey: "old",
  attachments: [
    { itemkey: "FIRST", path: "old-a.pdf" },
    { itemkey: "SECOND", path: "old-b.pdf" },
  ],
};

describe("durable attachment history", () => {
  beforeEach(() => {
    const values = new Map<string, unknown>();
    (globalThis as any).addon = { data: { config: { prefsPrefix: "test" } } };
    (globalThis as any).Zotero = {
      Prefs: {
        get: (name: string) => values.get(name),
        set: (name: string, value: unknown) => values.set(name, value),
      },
    };
    (globalThis as any).Services = { prefs: { savePrefFile: vi.fn() } };
  });

  it("matches only known attachment keys and never infers replacements", () => {
    const current = {
      ...old,
      citekey: "new",
      attachments: [
        { itemkey: "FIRST", path: "new-a.pdf" },
        { itemkey: "REPLACEMENT", path: "new-b.pdf" },
      ],
    };
    expect(attachmentChanges(current)).toBeUndefined();
    saveAttachmentBaseline(old);
    expect(attachmentChanges(current)).toEqual({
      previousCitekey: "old",
      attachmentMoves: [
        { itemkey: "FIRST", from: "old-a.pdf", to: "new-a.pdf" },
      ],
    });
    expect(
      attachmentChanges({ ...current, libraryURI: "other" }),
    ).toBeUndefined();
    expect(
      attachmentChanges({
        ...current,
        attachments: [current.attachments[0], current.attachments[0]],
      }),
    ).toBeUndefined();
  });

  it("reports a verified filename change without a citekey change", () => {
    saveAttachmentBaseline(old);
    expect(
      attachmentChanges({
        ...old,
        attachments: [{ itemkey: "FIRST", path: "renamed.pdf" }],
      }),
    ).toEqual({
      previousCitekey: "old",
      attachmentMoves: [
        { itemkey: "FIRST", from: "old-a.pdf", to: "renamed.pdf" },
      ],
    });
  });

  it("does not replace a baseline without explicit acknowledgement", () => {
    saveAttachmentBaseline(old);
    const current = {
      ...old,
      citekey: "new",
      attachments: [{ itemkey: "FIRST", path: "new-a.pdf" }],
    };
    saveAttachmentBaseline(current, true);
    expect(attachmentChanges(current)?.previousCitekey).toBe("old");
    saveAttachmentBaseline(current);
    expect(attachmentChanges(current)).toBeUndefined();
  });

  it("retains known paths when a file attachment path is unavailable", () => {
    saveAttachmentBaseline(old);
    const unavailable = {
      ...old,
      citekey: "new",
      attachments: [{ itemkey: "FIRST", isFile: true }],
    };
    saveAttachmentBaseline(unavailable);
    expect(attachmentChanges(unavailable)).toBeUndefined();
    expect(attachmentChanges({ ...old, citekey: "new" })?.previousCitekey).toBe(
      "old",
    );
  });

  it("stops rather than using corrupt history", () => {
    (globalThis as any).Zotero.Prefs.set("test.attachmentHistory", "not json");
    expect(() => attachmentChanges(old)).toThrow("Invalid attachment history");
  });
});
