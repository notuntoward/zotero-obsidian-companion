import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  showAlert: vi.fn(),
  showNotice: vi.fn(),
  getMainWindow: vi.fn(() => ({ focus: vi.fn() })),
  postToObsidian: vi.fn(),
  ensureObsidianConnection: vi.fn(),
  getItemPayload: vi.fn(),
  getNoteIdentities: vi.fn(),
  findNoteIdentity: vi.fn(),
  addCitationKeyCheck: vi.fn(),
  refreshNoteIndicators: vi.fn(),
  syncNoteIndicatorsManually: vi.fn(),
  regenBibtexKey: vi.fn(),
  toggleLeftPane: vi.fn(),
  toggleRightPane: vi.fn(),
}));

vi.mock("../src/utils/alert", () => ({
  getMainWindow: mocks.getMainWindow,
  showAlert: mocks.showAlert,
}));
vi.mock("../src/utils/progressNotice", () => ({
  showNotice: mocks.showNotice,
}));
vi.mock("../src/modules/obsidianConnection", () => ({
  ensureObsidianConnection: mocks.ensureObsidianConnection,
  postToObsidian: mocks.postToObsidian,
}));
vi.mock("../src/modules/obsidianPayload", () => ({
  getItemPayload: mocks.getItemPayload,
  getFieldSafe: (item: any, field: string) => item.getField(field) || undefined,
}));
vi.mock("../src/modules/citationKeyCheck", () => ({
  getNoteIdentities: mocks.getNoteIdentities,
  findNoteIdentity: mocks.findNoteIdentity,
  addCitationKeyCheck: mocks.addCitationKeyCheck,
  checkCitationKey: vi.fn(),
}));
vi.mock("../src/modules/noteIndicators", () => ({
  refreshNoteIndicators: mocks.refreshNoteIndicators,
  syncNoteIndicatorsManually: mocks.syncNoteIndicatorsManually,
}));
vi.mock("../src/modules/regenBibtex", () => ({
  regenBibtexKey: mocks.regenBibtexKey,
}));
vi.mock("../src/utils/paneUtils", () => ({
  toggleLeftPane: mocks.toggleLeftPane,
  toggleRightPane: mocks.toggleRightPane,
}));

import {
  createLitNotes,
  openLitNote,
  regenerateCitationKeys,
  updateLitNotes,
  regularItems,
  copyItemKeys,
} from "../src/modules/actions";

const mkItem = (citekey: string, regular = true) => ({
  citekey,
  isRegularItem: () => regular,
  getField: vi.fn((field: string) =>
    field === "title" ? `Title ${citekey}` : "",
  ),
  getCreators: () => [],
  addTag: vi.fn(),
  saveTx: vi.fn().mockResolvedValue(undefined),
});

describe("actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.addCitationKeyCheck.mockReset();
    (globalThis as any).Zotero = {
      BetterBibTeX: {},
      logError: vi.fn(),
      warn: vi.fn(),
      debug: vi.fn(),
      Prefs: { get: vi.fn(), set: vi.fn() },
    };
    (globalThis as any).addon = {
      data: { config: { prefsPrefix: "extensions.zotero.zoteroobsidian" } },
    };
    mocks.getMainWindow.mockReturnValue({ focus: vi.fn() });
    mocks.showNotice.mockReturnValue(true);
    mocks.refreshNoteIndicators.mockResolvedValue(undefined);
    mocks.ensureObsidianConnection.mockResolvedValue({ ready: true });
    mocks.getNoteIdentities.mockResolvedValue([]);
    mocks.getItemPayload.mockImplementation(async (item: any) => ({
      citekey: item.citekey,
      title: `Title ${item.citekey}`,
    }));
  });

  describe("regularItems", () => {
    it("keeps only regular items", () => {
      const regular = mkItem("a");
      const attachment = mkItem("b", false);
      expect(regularItems([regular, attachment])).toEqual([regular]);
    });
  });

  describe("copyItemKeys", () => {
    it("copies regular items' keys, one per line", () => {
      const addText = vi.fn().mockReturnThis();
      const copy = vi.fn();
      (globalThis as any).addon.data.ztoolkit = {
        Clipboard: vi.fn(function () {
          return { addText, copy };
        }),
      };
      copyItemKeys([
        { ...mkItem("a"), key: "J77PYLT4" },
        { ...mkItem("b", false), key: "ATTACH01" },
        { ...mkItem("c"), key: "RY5DLRZZ" },
      ]);
      expect(addText).toHaveBeenCalledWith(
        "J77PYLT4\nRY5DLRZZ",
        "text/unicode",
      );
      expect(copy).toHaveBeenCalled();
      expect(mocks.showNotice).toHaveBeenCalledWith(
        "Copied 2 Zotero item keys",
      );
    });
  });

  it("sends metadata updates in one batch and reports missing notes", async () => {
    mocks.postToObsidian.mockResolvedValue({
      success: true,
      results: [{ citekey: "a", status: "missing" }],
    });
    await updateLitNotes([mkItem("a")]);
    expect(mocks.postToObsidian).toHaveBeenCalledWith({
      action: "update",
      data: [{ citekey: "a", title: "Title a" }],
    });
    expect(mocks.showAlert.mock.calls[0][2]).toContain(
      "literature note not found",
    );
  });

  it("checks the note citation key before sending a manual update", async () => {
    const item = mkItem("a");
    const identity = { itemkey: "ABC", citekey: "note" };
    mocks.getNoteIdentities.mockResolvedValue([identity]);
    mocks.findNoteIdentity.mockReturnValue(identity);
    mocks.addCitationKeyCheck.mockImplementation(
      async (_item: any, payload: any) => {
        payload.citationKeyCheck = { citekey: "note", matches: [] };
      },
    );
    mocks.postToObsidian.mockResolvedValue({
      success: true,
      results: [{ citekey: "a", status: "missing" }],
    });
    await updateLitNotes([item]);
    expect(mocks.addCitationKeyCheck).toHaveBeenCalledWith(
      item,
      expect.anything(),
      identity,
    );
    expect(
      mocks.postToObsidian.mock.calls[0][0].data[0].citationKeyCheck,
    ).toEqual({ citekey: "note", matches: [] });
  });

  it("recommends BBT once across create and open without blocking either", async () => {
    const zotero = (globalThis as any).Zotero;
    delete zotero.BetterBibTeX;
    let shown = false;
    zotero.Prefs.get.mockImplementation(() => shown);
    zotero.Prefs.set.mockImplementation(() => {
      shown = true;
    });
    mocks.postToObsidian.mockResolvedValue({ success: true, results: [] });

    await createLitNotes([mkItem("a")]);
    await openLitNote([mkItem("a")]);

    expect(mocks.showNotice).toHaveBeenCalledOnce();
    expect(mocks.showNotice.mock.calls[0][0]).toContain(
      "Better BibTeX is not active",
    );
    expect(zotero.Prefs.set).toHaveBeenCalledWith(
      "extensions.zotero.zoteroobsidian.betterBibTeXNoticeShown",
      true,
      true,
    );
    expect(mocks.postToObsidian).toHaveBeenCalledTimes(2);
  });

  it("does not consume the BBT notice if it could not be displayed", async () => {
    const zotero = (globalThis as any).Zotero;
    delete zotero.BetterBibTeX;
    mocks.showNotice.mockReturnValue(false);
    mocks.postToObsidian.mockResolvedValue({ success: true, results: [] });

    await openLitNote([mkItem("a")]);

    expect(mocks.showNotice).toHaveBeenCalledOnce();
    expect(zotero.Prefs.set).not.toHaveBeenCalled();
    expect(mocks.postToObsidian).toHaveBeenCalledOnce();
  });

  it("does not recommend BBT when it is active", async () => {
    mocks.postToObsidian.mockResolvedValue({ success: true, results: [] });
    await createLitNotes([mkItem("a")]);
    expect(mocks.showNotice).not.toHaveBeenCalled();
  });

  describe("createLitNotes", () => {
    it("reviews a pipe-containing title and saves it before building the payload", async () => {
      let title = "Article | Publication";
      const item = {
        ...mkItem("a"),
        getField: vi.fn((field: string) => (field === "title" ? title : "")),
        setField: vi.fn((_field: string, value: string) => {
          title = value;
        }),
      };
      class Dialog {
        static current: any;
        elements = new Map<string, any>();
        buttons = new Map<string, any>();
        data: any;
        window = {
          document: { getElementById: (id: string) => this.elements.get(id) },
          close: () => this.data?.unloadCallback?.(),
        };
        constructor() {
          Dialog.current = this;
        }
        addCell(_row: number, _column: number, props: any) {
          const visit = (node: any) => {
            if (node.id)
              this.elements.set(node.id, {
                ...node.properties,
                textContent: "",
                focus: vi.fn(),
              });
            for (const child of node.children ?? []) visit(child);
          };
          visit(props);
          return this;
        }
        addButton(_label: string, id: string, options: any = {}) {
          this.buttons.set(id, options);
          return this;
        }
        setDialogData(data: any) {
          this.data = data;
          return this;
        }
        open() {
          this.data.loadCallback?.();
          return this;
        }
      }
      (globalThis as any).addon.data.ztoolkit = { Dialog };
      mocks.getItemPayload.mockImplementation(async () => ({
        citekey: "a",
        title,
      }));
      mocks.postToObsidian.mockResolvedValue({
        success: true,
        results: [{ citekey: "a", status: "created" }],
      });

      const pending = createLitNotes([item]);
      await Promise.resolve();
      expect(Dialog.current).toBeDefined();
      const dialog = Dialog.current;
      expect(item.setField).not.toHaveBeenCalled();
      dialog.elements.get("title-review-0").value = "Article";
      dialog.buttons.get("title-review-continue").callback();
      await pending;

      expect(item.setField).toHaveBeenCalledWith("title", "Article");
      expect(item.saveTx).toHaveBeenCalledOnce();
      expect(mocks.postToObsidian).toHaveBeenCalledWith({
        action: "create",
        data: [{ citekey: "a", title: "Article" }],
      });
      expect(item.saveTx.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.getItemPayload.mock.invocationCallOrder[0],
      );
    });

    it("does not build or post a payload when title review is cancelled", async () => {
      const item = {
        ...mkItem("a"),
        getField: (field: string) =>
          field === "title" ? "Article | Publication" : "",
        setField: vi.fn(),
      };
      class CancelDialog {
        data: any;
        addCell() {
          return this;
        }
        addButton() {
          return this;
        }
        setDialogData(data: any) {
          this.data = data;
          return this;
        }
        open() {
          this.data.unloadCallback();
          return this;
        }
      }
      (globalThis as any).addon.data.ztoolkit = { Dialog: CancelDialog };

      await createLitNotes([item]);

      expect(item.setField).not.toHaveBeenCalled();
      expect(item.saveTx).not.toHaveBeenCalled();
      expect(mocks.getItemPayload).not.toHaveBeenCalled();
      expect(mocks.postToObsidian).not.toHaveBeenCalled();
    });

    it("sends one batched create request without adding Zotero tags", async () => {
      mocks.postToObsidian.mockResolvedValue({
        success: true,
        results: [
          { citekey: "a", status: "created" },
          { citekey: "b", status: "skipped" },
          { citekey: "c", status: "overwritten" },
        ],
      });

      const items = [mkItem("a"), mkItem("b"), mkItem("c")];
      await createLitNotes(items);

      expect(mocks.postToObsidian).toHaveBeenCalledTimes(1);
      const body = mocks.postToObsidian.mock.calls[0][0];
      expect(body.action).toBe("create");
      expect(body.data.map((p: any) => p.citekey)).toEqual(["a", "b", "c"]);

      expect(items[0].addTag).not.toHaveBeenCalled();
      expect(items[1].addTag).not.toHaveBeenCalled();
      expect(items[2].addTag).not.toHaveBeenCalled();
      expect(mocks.showAlert).not.toHaveBeenCalled();
    });

    it("reconciles has-note indicators across the library after creating a note", async () => {
      mocks.postToObsidian.mockResolvedValue({
        success: true,
        results: [{ citekey: "a", status: "created" }],
      });

      await createLitNotes([mkItem("a")]);

      expect(mocks.refreshNoteIndicators).toHaveBeenCalledOnce();
      expect(mocks.refreshNoteIndicators).toHaveBeenCalledWith(true);
    });

    it("reports error results in a single alert", async () => {
      mocks.postToObsidian.mockResolvedValue({
        success: false,
        results: [
          { citekey: "a", status: "error", error: "vault write failed" },
        ],
      });

      await createLitNotes([mkItem("a")]);

      expect(mocks.showAlert).toHaveBeenCalledTimes(1);
      expect(mocks.showAlert.mock.calls[0][2]).toContain("vault write failed");
      expect(mocks.refreshNoteIndicators).not.toHaveBeenCalled();
    });

    it("surfaces a legacy { success:false, error } reply", async () => {
      mocks.postToObsidian.mockResolvedValue({
        success: false,
        error: "exists",
      });

      await createLitNotes([mkItem("a")]);

      expect(mocks.showAlert).toHaveBeenCalledTimes(1);
      expect(mocks.showAlert.mock.calls[0][2]).toContain("exists");
    });

    it("does not post when the connection is not ready", async () => {
      mocks.ensureObsidianConnection.mockResolvedValue({
        ready: false,
        error: "timeout",
      });

      await createLitNotes([mkItem("a")]);

      expect(mocks.postToObsidian).not.toHaveBeenCalled();
    });

    it("does nothing when there are no regular items", async () => {
      await createLitNotes([mkItem("a", false)]);
      expect(mocks.ensureObsidianConnection).not.toHaveBeenCalled();
      expect(mocks.postToObsidian).not.toHaveBeenCalled();
    });
  });

  describe("openLitNote", () => {
    it("sends one batched open request containing every payload", async () => {
      mocks.postToObsidian.mockResolvedValue({
        success: true,
        results: [
          { citekey: "a", status: "opened" },
          { citekey: "b", status: "missing" },
        ],
      });

      await openLitNote([mkItem("a"), mkItem("b")]);

      expect(mocks.postToObsidian).toHaveBeenCalledTimes(1);
      const body = mocks.postToObsidian.mock.calls[0][0];
      expect(body.action).toBe("open");
      expect(body.data.map((p: any) => p.citekey)).toEqual(["a", "b"]);
      expect(mocks.showAlert).not.toHaveBeenCalled();
    });

    it("alerts on error results only", async () => {
      mocks.postToObsidian.mockResolvedValue({
        success: false,
        results: [
          { citekey: "a", status: "missing" },
          { citekey: "b", status: "error", error: "boom" },
        ],
      });

      await openLitNote([mkItem("a"), mkItem("b")]);

      expect(mocks.showAlert).toHaveBeenCalledTimes(1);
      expect(mocks.showAlert.mock.calls[0][2]).toContain("boom");
    });
  });

  describe("regenerateCitationKeys", () => {
    it("delegates regular items to regenBibtexKey", async () => {
      const item = mkItem("a");
      await regenerateCitationKeys([item, mkItem("b", false)]);
      expect(mocks.regenBibtexKey).toHaveBeenCalledWith([item]);
    });
  });
});
