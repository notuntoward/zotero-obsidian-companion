declare const Zotero: any;

const DEBOUNCE_MS = 1000;

let observer: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let onChange: (() => void) | undefined;

function scheduleChange(event: string, type: string): void {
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

  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    onChange?.();
  }, DEBOUNCE_MS);
}

export function startCollectionChangeMonitor(callback: () => void): void {
  stopCollectionChangeMonitor();
  onChange = callback;
  observer = Zotero.Notifier.registerObserver(
    {
      notify: (event: string, type: string) => scheduleChange(event, type),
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
  onChange = undefined;
}
