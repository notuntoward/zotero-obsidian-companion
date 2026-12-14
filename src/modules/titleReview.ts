import { getFieldSafe } from "./obsidianPayload";

declare const addon: any;

interface Candidate {
  item: any;
  original: string;
  suggestion: string;
}

interface Decision {
  candidate: Candidate;
  title: string;
  include: boolean;
}

function normalized(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function suggestTitle(item: any, title: string): string {
  const known = new Set<string>();
  for (const creator of item.getCreators()) {
    for (const name of [
      creator.name,
      creator.lastName,
      [creator.firstName, creator.lastName].filter(Boolean).join(" "),
    ]) {
      if (name) known.add(normalized(name));
    }
  }
  for (const field of [
    "publicationTitle",
    "publisher",
    "websiteTitle",
    "blogTitle",
  ]) {
    const value = getFieldSafe(item, field);
    if (value) known.add(normalized(value));
  }
  const parts = title.split("|").map((part) => part.trim());
  while (
    parts.length > 1 &&
    parts[0] &&
    known.has(normalized(parts[parts.length - 1]))
  ) {
    parts.pop();
  }
  return parts.join(" - ").trim();
}

function askForTitles(
  candidates: Candidate[],
  win: any,
): Promise<Decision[] | null> {
  return new Promise((resolve, reject) => {
    const dialog = new addon.data.ztoolkit.Dialog(1, 1);
    dialog.addCell(0, 0, {
      tag: "div",
      namespace: "html",
      styles: {
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        padding: "12px",
        overflow: "auto",
        maxHeight: "75vh",
      },
      children: [
        {
          tag: "div",
          namespace: "html",
          properties: {
            textContent:
              "Review titles before creating literature notes. Included corrections will be saved in Zotero. Uncheck an item to skip it.",
          },
        },
        ...candidates.map((candidate, index) => ({
          tag: "div",
          namespace: "html",
          styles: {
            display: "flex",
            flexDirection: "column",
            gap: "5px",
            minWidth: "0",
          },
          children: [
            {
              tag: "div",
              namespace: "html",
              properties: { textContent: `Original: ${candidate.original}` },
              styles: { overflowWrap: "anywhere" },
            },
            {
              tag: "label",
              namespace: "html",
              children: [
                {
                  tag: "input",
                  namespace: "html",
                  id: `title-review-include-${index}`,
                  attributes: { type: "checkbox" },
                  properties: { checked: true },
                },
                {
                  tag: "span",
                  namespace: "html",
                  properties: { textContent: " Include this item" },
                },
              ],
            },
            {
              tag: "label",
              namespace: "html",
              attributes: { for: `title-review-${index}` },
              properties: { textContent: "Corrected title" },
            },
            {
              tag: "textarea",
              namespace: "html",
              id: `title-review-${index}`,
              attributes: { rows: "2" },
              properties: { value: candidate.suggestion },
              styles: { width: "100%", boxSizing: "border-box" },
            },
          ],
        })),
        {
          tag: "div",
          namespace: "html",
          id: "title-review-error",
          attributes: { role: "alert" },
          styles: { color: "#b00020", whiteSpace: "normal" },
        },
      ],
    });
    dialog.addButton("Save titles and continue", "title-review-continue", {
      noClose: true,
      callback: () => {
        try {
          const doc = dialog.window.document;
          const decisions: Decision[] = candidates.map((candidate, index) => {
            const input = doc.getElementById(
              `title-review-${index}`,
            ) as HTMLTextAreaElement | null;
            const include = doc.getElementById(
              `title-review-include-${index}`,
            ) as HTMLInputElement | null;
            if (!input || !include)
              throw new Error("Title review controls are unavailable.");
            return {
              candidate,
              title: input.value.trim(),
              include: include.checked,
            };
          });
          const invalid = decisions.findIndex(
            (decision) =>
              decision.include &&
              (!decision.title || /[|\r\n]/.test(decision.title)),
          );
          if (invalid !== -1) {
            const error = doc.getElementById("title-review-error");
            if (!error)
              throw new Error("Title review error display is unavailable.");
            error.textContent =
              "Included titles must be a nonempty single line without |. Correct the title or uncheck the item.";
            doc.getElementById(`title-review-${invalid}`)?.focus();
            return;
          }
          resolve(decisions);
          dialog.window.close();
        } catch (error) {
          reject(error);
          dialog.window?.close();
        }
      },
    });
    dialog.addButton("Cancel", "title-review-cancel");
    dialog.setDialogData({ unloadCallback: () => resolve(null) });
    const width = Number.isFinite(win?.screen?.availWidth)
      ? Math.min(720, win.screen.availWidth - 40)
      : 720;
    const height = Number.isFinite(win?.screen?.availHeight)
      ? Math.min(560, win.screen.availHeight - 40)
      : 560;
    dialog.open("Review Zotero titles", {
      width,
      height,
      centerscreen: true,
      resizable: true,
      fitContent: false,
    });
  });
}

export async function reviewPipeTitles(
  items: any[],
  win: any,
): Promise<any[] | null> {
  const candidates: Candidate[] = [];
  for (const item of items) {
    const original = String(item.getField("title") || "");
    if (original.includes("|"))
      candidates.push({
        item,
        original,
        suggestion: suggestTitle(item, original),
      });
  }
  if (!candidates.length) return items;

  const decisions = await askForTitles(candidates, win);
  if (!decisions) return null;
  const skipped = new Set(
    decisions
      .filter((decision) => !decision.include)
      .map((decision) => decision.candidate.item),
  );
  const included = decisions.filter((decision) => decision.include);
  for (const { candidate } of included) {
    if (candidate.item.getField("title") !== candidate.original) {
      throw new Error(
        "A Zotero title changed during review. No titles were saved and no notes were created; retry the command.",
      );
    }
  }
  for (const item of items) {
    if (
      !skipped.has(item) &&
      !candidates.some((candidate) => candidate.item === item) &&
      String(item.getField("title") || "").includes("|")
    ) {
      throw new Error(
        "A Zotero title changed during review. No titles were saved and no notes were created; retry the command.",
      );
    }
  }
  let saved = 0;
  for (const { candidate, title } of included) {
    try {
      if (candidate.item.getField("title") !== candidate.original)
        throw new Error("The title changed during review.");
      candidate.item.setField("title", title);
      await candidate.item.saveTx();
      if (candidate.item.getField("title") !== title)
        throw new Error("The saved title does not match the approved title.");
      saved++;
    } catch (error) {
      throw new Error(
        `Could not save a reviewed Zotero title (${saved} already saved). No literature notes were created. Check Zotero before retrying: ${String(error)}`,
      );
    }
  }
  return items.filter((item) => !skipped.has(item));
}
