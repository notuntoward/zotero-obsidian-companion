import { beforeEach, describe, expect, it, vi } from "vitest";
import { reviewPipeTitles, suggestTitle } from "../src/modules/titleReview";

class DialogStub {
  static current: DialogStub;
  elements = new Map<string, any>();
  buttons = new Map<string, any>();
  data: any;
  window = {
    closed: false,
    document: { getElementById: (id: string) => this.elements.get(id) },
    close: () => {
      this.window.closed = true;
      this.data.unloadCallback();
    },
  };
  constructor() {
    DialogStub.current = this;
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
    return this;
  }
  submit() {
    this.buttons.get("title-review-continue").callback();
  }
}

function item(
  initial: string,
  fields: Record<string, string> = {},
  creators: any[] = [],
) {
  let title = initial;
  return {
    getField: (field: string) =>
      field === "title" ? title : fields[field] || "",
    getCreators: () => creators,
    setField: vi.fn((_field: string, value: string) => {
      title = value;
    }),
    saveTx: vi.fn().mockResolvedValue(undefined),
    changeTitle: (value: string) => {
      title = value;
    },
  };
}

describe("Zotero title review", () => {
  beforeEach(() => {
    (globalThis as any).addon = { data: { ztoolkit: { Dialog: DialogStub } } };
  });

  it("removes only matching trailing creator and publication segments", () => {
    const article = item("", { publicationTitle: "The Journal" }, [
      { firstName: "Anne", lastName: "Morris" },
    ]);
    expect(
      suggestTitle(article, "Actual Article | Anne Morris | The Journal"),
    ).toBe("Actual Article");
    expect(
      suggestTitle(article, "The Journal | Actual Article | Unknown Desk"),
    ).toBe("The Journal - Actual Article - Unknown Desk");
    expect(
      suggestTitle(article, "Actual Article | Unknown Desk | The Journal"),
    ).toBe("Actual Article - Unknown Desk");
  });

  it("leaves titles without pipes untouched", async () => {
    const clean = item("Already clean");
    expect(await reviewPipeTitles([clean], {})).toEqual([clean]);
    expect(clean.setField).not.toHaveBeenCalled();
  });

  it("validates every included title before saving, and skips only unchecked items", async () => {
    const clean = item("Clean title");
    const first = item("First | unknown");
    const skipped = item("Second | unknown");
    const pending = reviewPipeTitles([clean, first, skipped], {});
    const dialog = DialogStub.current;
    dialog.elements.get("title-review-0").value = "still | invalid";
    dialog.elements.get("title-review-include-1").checked = false;
    dialog.submit();
    expect(dialog.window.closed).toBe(false);
    expect(dialog.elements.get("title-review-error").textContent).toContain(
      "nonempty single line without |",
    );
    expect(first.setField).not.toHaveBeenCalled();
    dialog.elements.get("title-review-0").value = "  ";
    dialog.submit();
    expect(dialog.window.closed).toBe(false);
    dialog.elements.get("title-review-0").value = "First\nSecond";
    dialog.submit();
    expect(dialog.window.closed).toBe(false);
    dialog.elements.get("title-review-0").value = "First corrected";
    dialog.submit();
    expect(await pending).toEqual([clean, first]);
    expect(first.getField("title")).toBe("First corrected");
    expect(first.saveTx).toHaveBeenCalledOnce();
    expect(skipped.setField).not.toHaveBeenCalled();
    expect(clean.setField).not.toHaveBeenCalled();
  });

  it("does not write anything when the dialog is cancelled or every item is skipped", async () => {
    const first = item("First | suffix");
    let pending = reviewPipeTitles([first], {});
    DialogStub.current.window.close();
    expect(await pending).toBeNull();
    pending = reviewPipeTitles([first], {});
    DialogStub.current.elements.get("title-review-include-0").checked = false;
    DialogStub.current.submit();
    expect(await pending).toEqual([]);
    expect(first.setField).not.toHaveBeenCalled();
    expect(first.saveTx).not.toHaveBeenCalled();
  });

  it("does not overwrite a title changed while the review is open", async () => {
    const first = item("First | suffix");
    const second = item("Second | suffix");
    const pending = reviewPipeTitles([first, second], {});
    second.changeTitle("Edited elsewhere");
    DialogStub.current.submit();
    await expect(pending).rejects.toThrow("changed during review");
    expect(first.setField).not.toHaveBeenCalled();
    expect(second.getField("title")).toBe("Edited elsewhere");
  });

  it("stops if an originally clean title gains a pipe during review", async () => {
    const first = item("First | suffix");
    const clean = item("Clean title");
    const pending = reviewPipeTitles([first, clean], {});
    clean.changeTitle("Clean | changed");
    DialogStub.current.submit();
    await expect(pending).rejects.toThrow("changed during review");
    expect(first.setField).not.toHaveBeenCalled();
  });

  it("reports a failed save and any earlier successful corrections", async () => {
    const first = item("First | suffix");
    const second = item("Second | suffix");
    second.saveTx.mockRejectedValue(new Error("database unavailable"));
    const pending = reviewPipeTitles([first, second], {});
    DialogStub.current.submit();
    await expect(pending).rejects.toThrow("1 already saved");
    expect(first.getField("title")).toBe("First - suffix");
    expect(second.saveTx).toHaveBeenCalledOnce();
  });
});
