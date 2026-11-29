declare const Zotero: any;

const DEBOUNCE_MS = 100;

let observer: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let onChange: ((itemIDs: number[]) => void) | undefined;
const changedItemIDs = new Set<number>();

function scheduleChange(event: string, type: string, ids: number[]): void {
  const supportedEvent = [
    "add",
    "modify",
    "delete",
    "trash",
    "restore",
  ].includes(event);
  if (
    !supportedEvent ||
    (type !== "collection-item" && type !== "collection" && type !== "item")
  )
    return;

  if (type === "item") for (const id of ids) changedItemIDs.add(id);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    const itemIDs = [...changedItemIDs];
    changedItemIDs.clear();
    onChange?.(itemIDs);
  }, DEBOUNCE_MS);
}

export function startCollectionChangeMonitor(
  callback: (itemIDs: number[]) => void,
): void {
  stopCollectionChangeMonitor();
  onChange = callback;
  observer = Zotero.Notifier.registerObserver(
    {
      notify: (event: string, type: string, ids: number[] = []) =>
        scheduleChange(event, type, ids),
    },
    ["collection", "collection-item", "item"],
    "zotero-obsidian-changes",
  );
}

export function stopCollectionChangeMonitor(): void {
  if (observer !== undefined) Zotero.Notifier.unregisterObserver(observer);
  observer = undefined;
  if (timer) clearTimeout(timer);
  timer = undefined;
  changedItemIDs.clear();
  onChange = undefined;
}
