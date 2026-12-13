import { writeDurablePreference } from "./durablePreference";
import type { ZoteroItemPayload } from "./obsidianPayload";

declare const Zotero: any;
declare const addon: any;

type Snapshot = {
  libraryURI: string;
  itemkey: string;
  citekey: string;
  attachments: Array<{ itemkey: string; path: string }>;
};

function preference(): string {
  return `${addon.data.config.prefsPrefix}.attachmentHistory`;
}

function snapshot(payload: ZoteroItemPayload): Snapshot | undefined {
  if (
    !payload.libraryURI ||
    !payload.itemkey ||
    !payload.citekey ||
    !Array.isArray(payload.attachments)
  )
    return;
  const attachments: Snapshot["attachments"] = [];
  const keys = new Set<string>();
  for (const attachment of payload.attachments) {
    if (
      !attachment.itemkey ||
      keys.has(attachment.itemkey) ||
      (attachment.isFile && !attachment.path)
    )
      return;
    keys.add(attachment.itemkey);
    if (attachment.path)
      attachments.push({ itemkey: attachment.itemkey, path: attachment.path });
  }
  return {
    libraryURI: payload.libraryURI,
    itemkey: payload.itemkey,
    citekey: payload.citekey,
    attachments,
  };
}

function read(): Snapshot[] {
  const raw = Zotero.Prefs.get(preference(), true);
  if (raw === undefined || raw === null) return [];
  let entries: unknown;
  try {
    entries = JSON.parse(raw);
  } catch {
    throw new Error(
      "Invalid attachment history; automatic reconciliation stopped.",
    );
  }
  if (
    !Array.isArray(entries) ||
    entries.some((entry) => {
      if (!entry || typeof entry !== "object") return true;
      const value = entry as Snapshot;
      return (
        typeof value.libraryURI !== "string" ||
        !value.libraryURI ||
        typeof value.itemkey !== "string" ||
        !value.itemkey ||
        typeof value.citekey !== "string" ||
        !value.citekey ||
        !Array.isArray(value.attachments) ||
        value.attachments.some(
          (attachment) =>
            !attachment ||
            typeof attachment.itemkey !== "string" ||
            !attachment.itemkey ||
            typeof attachment.path !== "string" ||
            !attachment.path,
        ) ||
        new Set(value.attachments.map((attachment) => attachment.itemkey))
          .size !== value.attachments.length
      );
    }) ||
    new Set(
      entries.map((entry) => JSON.stringify([entry.libraryURI, entry.itemkey])),
    ).size !== entries.length
  )
    throw new Error(
      "Invalid attachment history; automatic reconciliation stopped.",
    );
  return entries as Snapshot[];
}

export function attachmentChanges(
  payload: ZoteroItemPayload,
): ZoteroItemPayload["zoteroChanges"] | undefined {
  const current = snapshot(payload);
  if (!current) return;
  const old = read().find(
    (entry) =>
      entry.libraryURI === current.libraryURI &&
      entry.itemkey === current.itemkey,
  );
  if (!old) return;
  const paths = new Map(
    old.attachments.map((attachment) => [attachment.itemkey, attachment.path]),
  );
  const attachmentMoves = current.attachments.flatMap((attachment) => {
    const from = paths.get(attachment.itemkey);
    return from && from !== attachment.path
      ? [{ itemkey: attachment.itemkey, from, to: attachment.path }]
      : [];
  });
  return old.citekey !== current.citekey || attachmentMoves.length
    ? { previousCitekey: old.citekey, attachmentMoves }
    : undefined;
}

export function saveAttachmentBaseline(
  payload: ZoteroItemPayload,
  onlyIfMissing = false,
): void {
  const current = snapshot(payload);
  if (!current) return;
  const entries = read();
  const index = entries.findIndex(
    (entry) =>
      entry.libraryURI === current.libraryURI &&
      entry.itemkey === current.itemkey,
  );
  if (index >= 0 && onlyIfMissing) return;
  if (index >= 0 && JSON.stringify(entries[index]) === JSON.stringify(current))
    return;
  if (index >= 0) entries[index] = current;
  else entries.push(current);
  writeDurablePreference(
    preference(),
    JSON.stringify(entries),
    "Cannot persist attachment history; automatic reconciliation stopped",
  );
}
