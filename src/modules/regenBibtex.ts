import { focusMainWindow, getMainWindow, showAlert } from "../utils/alert";
import { getCiteKey } from "./obsidianPayload";

export async function regenBibtexKey(items: any[]) {
  if (!(Zotero as any).BetterBibTeX) {
    showAlert(
      getMainWindow(),
      "Obsidian",
      "Better BibTeX is not installed. Cannot regenerate keys.",
    );
    return;
  }

  await (Zotero as any).BetterBibTeX.ready;

  const selectedItems = Array.isArray(items) ? items : items ? [items] : [];
  if (!selectedItems.length) {
    return;
  }

  const win = getMainWindow();
  const Services = (globalThis as any).Services;

  for (const item of selectedItems) {
    if (!item.isRegularItem()) continue;

    await item.reload();
    const oldKey = await getCiteKey(item);

    // propose() is synchronous and returns a string (or falsy if no key).
    const proposedKey =
      (Zotero as any).BetterBibTeX.KeyManager.propose(item) || "";

    let finalKey = "";
    if (win && Services?.prompt) {
      focusMainWindow(win);
      const input = { value: proposedKey };
      const confirmed = Services.prompt.prompt(
        win,
        "Edit Citation Key",
        `${item.getField("title")}\n\nProposed key:`,
        input,
        null,
        {},
      );
      if (!confirmed) {
        break; // user cancelled
      }
      finalKey = input.value;
    } else {
      finalKey = proposedKey; // fallback silently if no UI
    }

    if (finalKey && finalKey !== oldKey) {
      let currentKey = await getCiteKey(item);
      for (let attempt = 0; attempt < 3 && currentKey !== finalKey; attempt++) {
        if (currentKey !== oldKey) {
          throw new Error(
            "Zotero's citation key changed while editing; retry.",
          );
        }
        item.setField("citationKey", finalKey);
        await item.saveTx({ skipDateModifiedUpdate: true });
        await item.reload();
        currentKey = await getCiteKey(item);
        if (currentKey === finalKey) break;
        if (currentKey !== oldKey || attempt === 2) {
          throw new Error(
            "Zotero did not retain the selected citation key. Check Better BibTeX and retry.",
          );
        }
        await Zotero.Promise.delay(100);
        currentKey = await getCiteKey(item);
      }
    }

    // Give BBT's background scheduler a moment to breathe
    await Zotero.Promise.delay(100);
  }
}
