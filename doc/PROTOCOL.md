# Zotero–Saver protocol

The Zotero companion posts to `http://127.0.0.1:27124/lit-note`.

## Requests

- `{ action: "create" | "open", data: ZoteroItemPayload[] }`
- `{ action: "open-note-path", notePath, itemkey }` opens a reported note after
  rechecking its path and item key; it does not change the note.
- `{ action: "cleanup-obs-lit-note-tag" }` removes only the old `obsLitNote`
  Zotero tag and normalized `obslitnote` note value. It returns counts and
  per-note errors; all other tags are preserved.
- `{ action: "fill-missing-library-uris", notes: [{ notePath, itemkey, libraryURI }] }`
  fills missing identities only after unique Zotero matches are rechecked.
  Saver rechecks note-level uniqueness and metadata, then places URIs after
  `zotero_tags`, or after `zotero_item_key` when tags are absent.
  The companion runs this backfill before automatic startup reconciliation and
  requested manual scans. It fills only notes with a unique active match across
  accessible user and group libraries; ambiguous or missing matches are left
  unchanged.
- `{ action: "sync" | "update", data: ZoteroItemPayload[] }` performs automatic
  reconciliation or prepares a previewed metadata update.
- `{ action: "apply-sync" | "validate-zotero-key", token, data: [ZoteroItemPayload] }`
  revalidates and applies a one-use prepared plan.
- `{ action: "review-uncertain", itemkey, libraryURI, operation, title?, attachments?, attachmentCheckError?, attachmentPaths? }`
  reports an unknown outcome, current attachment details, and any source or
  destination paths saved before a move. Older journal entries may lack paths.
- `{ action: "collect-preserved-attachments" }` returns snapshots of legacy
  preservation properties from notes directly inside the configured literature
  folder, with note paths and available Zotero identities.
- `{ action: "set-preserved-attachment-inventory", snapshots }` publishes the
  companion's machine-local inventory to Saver for this session.
- `{ action: "remove-preserved-attachments", snapshots }` removes legacy
  properties only after Saver verifies they were published and rechecks each
  note's identity and property values. Per-note failures are retryable.

Zotero batches selected items into one request. The companion refreshes the
non-tag note indicator after creation and reports error results in one alert.

## Replies and plans

Saver replies with `{ success, results: [{ citekey, status, error? }] }`.
Results can include `created`, `overwritten`, `opened`, `updated`, `skipped`,
`missing`, `error`, `attachment-error`, `pending-review`, `prepared`, and
`set-zotero-key`. A prepared result carries a one-use token; `set-zotero-key`
also carries expected and selected keys.

Before applying a plan or changing Zotero, re-read the payload and validate the
token, saved keys, note snapshot, and attachment snapshots. Never treat a
prepared plan as a completed update. If `needsAttachmentCheck` is set, enumerate
attachment paths in accessible user and group libraries, including trashed
items, and send `zoteroAttachmentPaths` with `apply-sync`. Fail closed when the
inventory or any required path is unavailable.

`GET /lit-note-indicator-identities` returns a complete indicator snapshot and
the count of notes without item keys. The column swaps snapshots atomically and
persists only identities; cached matches are stale when offline, and missing or
ambiguous identities remain unknown. `GET /lit-note-identities` returns
indexed identities, note modification metadata, and Obsidian note paths.

Before removing legacy properties, the companion persists and reads back the
collected snapshots, then publishes them. It republishes the inventory after
Saver restarts. Preservation records returned by attachment moves and recovery
are persisted before acknowledging their journal entries. Unverified records
from interrupted operations must not be treated as proof that files exist.
Attachment reviews use `GET /lit-note-review-requests?bulk=1&preservation=1`;
Saver refuses to offer pending attachment moves to older companions or without
the published inventory. Neither migration nor inventory collection deletes
attachment files.

Manual citation-key choices use `citationKeyCheck` with matches from accessible
Zotero libraries, rechecked before changing Zotero. Lookup failures stop that
operation. Automatic sync payloads (`automaticAttachments: true`) follow the
current Zotero citekey for a uniquely associated library/item without requiring
a key choice or rename confirmation; they do not change Zotero's citekey.

## Collections and automatic reconciliation

Sync payloads carry the current direct collection names when Zotero lookup
succeeds. Saver normalizes those names for `zotero_collections` (lowercase;
spaces and underscores become `-`; the Companion's collision log mirrors this);
hierarchy is not represented. Zotero is authoritative for this property: when
`collections` is present, Saver writes the supplied membership, including an
explicit empty list. There are no collection baselines or collection conflict
reviews. Missing `collections` (including from an older companion) is unknown
data, not an empty list, and must preserve the existing note value.

`zotero_tags` and `zotero_collections` are list properties and remain present
when empty. Newly created notes write both properties as lists. When an existing
note is missing either property, Saver repairs it through Obsidian's frontmatter
API, using `[]` when no value is available. A canceled or otherwise
unapproved operation must not mutate the note.

The automatic path debounces notifications for 100 ms and requires unchanged
item/attachment snapshots for 500 ms. Snapshot retries use that deadline;
offline and failed-operation retries retain their 3-second interval. Verified
automatic library/item associations do not enumerate Zotero libraries for an
Obsidian-key choice they will not offer; manual choices and legacy associations
still use `citationKeyCheck`. Prepared plans are revalidated before applying.
The automatic path retries when Obsidian becomes available.
Changed-item notifications prioritize their verified library/item identities before
the broad scan and library-URI backfill. The priority pass still builds the full
association index, checks for duplicates, observes the settling window, and
revalidates prepared plans. A new notification interrupts the scan before its
next item or batch; an already-running apply finishes and is revalidated. An
ongoing citation-key update may show a neutral progress notice while Zotero is
active; blocked, offline, and finished work does not retain that notice.

In-session item and collection rescans use `preserveExisting: true` on
`initial-review-scan-start`; they retain existing reviews and skip resending
unchanged inputs after reading fresh note metadata and Zotero payloads.
Native item IDs invalidate the affected regular item, including the parent of
an attachment whose serialized fields are unchanged. Unresolved or deleted
items force a full scan. Changes to indexed note associations also force
reconciliation, including newly duplicated item identities. Startup, manual
rescans, and changed Obsidian sessions still perform full rechecks; attachment
verification and prepared plans are never reused as write authorization.
Payloads identify the Zotero library by name and attachments by item
key. When the companion's key-choice workflow changes a citekey in Zotero,
`zoteroChanges` records the prior key and only file moves verified by the same
attachment item key; preserve it when revalidating and applying the one-use plan.
For direct Zotero edits the companion also records a durable machine-local
baseline for uniquely associated items, keyed by library/item and attachment
item key. It sends `zoteroChanges` with the prior citekey and verified path
moves, retaining that baseline through offline periods, restarts, settling,
reviews, ordinary skipped results, and errors, including partial repairs. It
advances only after a fresh matching Zotero snapshot and either a complete
`updated` response or a `skipped` response with the explicit boolean
`attachmentRenameLinksChecked: true`. Saver sends that boolean only after it has
checked for remaining old attachment-rename links. Cancellation, unconfirmed
skips, and stale snapshots do not acknowledge the history.
When no baseline exists, it does not invent moves; a first baseline can be
captured when the note and Zotero citekeys already match. If Zotero changed
before this companion had a baseline, its earlier paths cannot be recovered
from this history. Saver blocks an automatic citation-key change when the item
has file attachments but `zoteroChanges` is absent, because unknown old paths
may still have links elsewhere in the vault. Saver also blocks reconciliation
when a missing managed old attachment is not covered by a supplied verified
move; a uniquely generated new filename alone does not authorize vault-wide
link changes. Ambiguity, unavailable paths, occupied note destinations, and
identity changes remain blockers; automatic updates do not delete files.

Automatic checks can be paused; recovery and manual checks must remain
available. Paused scan starts preserve existing reviews and finish with
`paused`. Keep the automatic-attachment journal when recovery returns
`automaticRecoveryPending` until the recovered plan has been durably handed off.
Zotero item add, modify, delete, trash, and restore notifications trigger a
debounced rescan, including direct citation-key and attachment changes. Note
links do not store attachment history; unmatched links without verified item-key
moves require review and are not paired by filename or extension alone.
