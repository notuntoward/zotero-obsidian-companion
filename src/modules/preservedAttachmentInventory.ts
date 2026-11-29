import { writeDurablePreference } from "./durablePreference";

declare const Zotero: any;
declare const addon: any;

let publication: Promise<void> = Promise.resolve();

export interface PreservedAttachmentSnapshot {
  notePath: string;
  itemkey?: string;
  libraryURI?: string;
  preservedKeys?: unknown;
  preservedCopies?: unknown;
}

function preference(): string {
  return `${addon.data.config.prefsPrefix}.preservedAttachmentInventory`;
}

function validSnapshot(value: unknown): value is PreservedAttachmentSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.notePath === "string" &&
    record.notePath.length > 0 &&
    !/^(?:[a-z]:|[/\\])/i.test(record.notePath) &&
    !record.notePath.split(/[/\\]/).includes("..") &&
    (record.itemkey === undefined || typeof record.itemkey === "string") &&
    (record.libraryURI === undefined ||
      typeof record.libraryURI === "string") &&
    (Object.hasOwn(record, "preservedKeys") ||
      Object.hasOwn(record, "preservedCopies"))
  );
}

export function hasPreservedAttachmentInventory(): boolean {
  try {
    const raw: unknown = Zotero.Prefs.get(preference(), true);
    return raw !== undefined && raw !== null;
  } catch (error) {
    throw new Error(
      `Cannot read the preserved attachment inventory: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function readPreservedAttachmentInventory(): PreservedAttachmentSnapshot[] {
  let raw: unknown;
  try {
    raw = Zotero.Prefs.get(preference(), true);
  } catch (error) {
    throw new Error(
      `Cannot read the preserved attachment inventory: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (raw === undefined || raw === null) return [];
  if (typeof raw !== "string")
    throw new Error("Invalid preserved attachment inventory.");
  let records: unknown;
  try {
    records = JSON.parse(raw);
  } catch {
    throw new Error("Invalid preserved attachment inventory.");
  }
  if (!Array.isArray(records) || !records.every(validSnapshot))
    throw new Error("Invalid preserved attachment inventory.");
  return records;
}

export function savePreservedAttachmentSnapshots(
  snapshots: PreservedAttachmentSnapshot[],
): void {
  if (!snapshots.every(validSnapshot))
    throw new Error("Invalid preserved attachment snapshot.");
  const records = readPreservedAttachmentInventory();
  const known = new Set(records.map((record) => JSON.stringify(record)));
  for (const snapshot of snapshots) {
    const identity = JSON.stringify(snapshot);
    if (!known.has(identity)) {
      records.push(snapshot);
      known.add(identity);
    }
  }
  writeDurablePreference(
    preference(),
    JSON.stringify(records),
    "Cannot persist the preserved attachment inventory",
    true,
  );
  const saved = new Set(
    readPreservedAttachmentInventory().map((record) => JSON.stringify(record)),
  );
  if (snapshots.some((snapshot) => !saved.has(JSON.stringify(snapshot))))
    throw new Error("Could not verify the preserved attachment inventory.");
}

function failureDetail(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const response = value as Record<string, unknown>;
  if (typeof response.error === "string") return `: ${response.error}`;
  if (Array.isArray(response.errors))
    return `: ${response.errors.filter((error) => typeof error === "string").join("; ")}`;
  return "";
}

export async function publishPreservedAttachmentInventory(
  post: (request: object) => Promise<unknown>,
): Promise<void> {
  const pending = publication.then(async () => {
    const installed = await post({
      action: "set-preserved-attachment-inventory",
      snapshots: readPreservedAttachmentInventory(),
    });
    if (
      !installed ||
      typeof installed !== "object" ||
      (installed as Record<string, unknown>).success !== true
    )
      throw new Error(
        `Could not share the preserved attachment inventory${failureDetail(installed)}`,
      );
  });
  publication = pending.catch(() => undefined);
  return pending;
}

export async function initializePreservedAttachmentInventory(
  post: (request: object) => Promise<unknown>,
): Promise<void> {
  if (!hasPreservedAttachmentInventory()) savePreservedAttachmentSnapshots([]);
  await publishPreservedAttachmentInventory(post);
}

export async function saveReceivedPreservation(
  value: unknown,
  itemkey: string,
  libraryURI: string,
  post: (request: object) => Promise<unknown>,
): Promise<void> {
  if (value === undefined) return;
  if (
    !validSnapshot(value) ||
    value.itemkey !== itemkey ||
    value.libraryURI !== libraryURI ||
    !Array.isArray(value.preservedCopies) ||
    !value.preservedCopies.length
  )
    throw new Error("Obsidian returned invalid attachment preservation data.");
  savePreservedAttachmentSnapshots([value]);
  await publishPreservedAttachmentInventory(post);
}

export async function capturePreservedAttachmentSnapshots(
  post: (request: object) => Promise<unknown>,
): Promise<PreservedAttachmentSnapshot[]> {
  const collected = await post({ action: "collect-preserved-attachments" });
  if (
    !collected ||
    typeof collected !== "object" ||
    (collected as Record<string, unknown>).success !== true
  )
    throw new Error(
      `Could not collect preserved attachment records${failureDetail(collected)}`,
    );
  const snapshots = (collected as Record<string, unknown>).snapshots;
  if (
    !Array.isArray(snapshots) ||
    !snapshots.every(validSnapshot) ||
    new Set(snapshots.map((snapshot) => snapshot.notePath)).size !==
      snapshots.length
  )
    throw new Error("Obsidian returned invalid preserved attachment records.");

  savePreservedAttachmentSnapshots(snapshots);
  await publishPreservedAttachmentInventory(post);
  return snapshots;
}

export async function migratePreservedAttachmentSnapshots(
  post: (request: object) => Promise<unknown>,
): Promise<number> {
  const snapshots = await capturePreservedAttachmentSnapshots(post);
  if (!snapshots.length) return 0;
  const removed = await post({
    action: "remove-preserved-attachments",
    snapshots,
  });
  if (
    !removed ||
    typeof removed !== "object" ||
    (removed as Record<string, unknown>).success !== true ||
    (removed as Record<string, unknown>).removed !== snapshots.length
  )
    throw new Error(
      `Could not remove all preserved attachment properties${failureDetail(removed)}`,
    );
  return snapshots.length;
}
