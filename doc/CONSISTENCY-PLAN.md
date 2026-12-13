# Zotero–Obsidian consistency plan

## Goal and boundaries

Keep companion literature notes consistent with Zotero as collection
membership, collection names, citation keys, and attachment paths change.
An existing Zotero library must work without any previous plugin history.
Arbitrary third-party note-linking schemes are outside this plan.

Zotero supplies collection membership and names. Personal note tags and body
content remain Obsidian-owned. Mapping collections or Zotero tags to Obsidian
tags is future work, not part of this plan.

Preserve existing notes and attachments, identify items by library and item key,
and stop rather than guess when an association or file identity is ambiguous.
Changes across the apps are not atomic; expose partial results and recovery.
External or unindexed links cannot be guaranteed to update.

## Current state and next step

- Stage: Stage 5 citation-key and attachment reconciliation is implemented and
  covered by focused tests; live Zotero behavior still needs testing.
- Next: verify direct-edit history, cross-note links, and rendered highlights in the coordinated real-app workflow, then complete Stage 6 manual behavior checks.
- Direct edits have a machine-local, durable item-key attachment baseline. Retain it across partial failures, unconfirmed skips, reviews, and restarts; a complete update or explicitly confirmed link-checked skip with a matching fresh Zotero snapshot acknowledges it. Existing libraries without a baseline cannot recover earlier paths.
- Collection names and Zotero tags are normalized to lowercase, hyphen-separated lists (spaces and underscores become `-`) without `obsLitNote`; hierarchy is not represented.
- Zotero collection membership is authoritative when collection data is present; Saver updates `zotero_collections` without collection baselines or conflict reviews. Missing collection data preserves the existing value.
- New and synchronized literature notes keep `zotero_tags` and `zotero_collections` as lists, using `[]` when empty; missing properties on existing notes are repaired through Obsidian's frontmatter API.
- Regen Citation Key saves the confirmed key and verifies it after reloading the Zotero item; Cancel leaves the saved key unchanged.
- The user confirmed the current `3Blue1Brown24WvizIntroGPTtransfrmr` note has `zotero_collections`; no live repair was needed for that property.
- The verified Companion XPI was installed after backing up the previous XPI. The user reports Zotero 10.0.8; restart Zotero to load and behavior-test the new code.
- A reviewed batch cancellation cancels before applying, but unexpected apply-time failures can leave partial writes.
- The user reports no pending reviews after starting both apps. Treat the
  earlier attachment cleanup as completed unless a check finds a new problem.
- New-computer setup and configuration recovery are documented in the
  [Companion README](../README.md#moving-to-a-new-computer).
- Preservation-property migration and the local archive inventory are
  implemented. The live scan found no remaining properties in the configured
  literature-note folder after saving four note records locally.
- Blockers: notes without a unique active Zotero match remain unresolved.

## Stages and test gates

### 1. Reliable collection data

- [x] Share collection extraction between creation, manual update, and automatic
      sync payloads; retain current note formatting.
- [x] Distinguish an empty list, missing protocol data, and an incomplete or
      failed lookup. Never turn a failed lookup into an empty list.
- [x] Detect and log names that collide after existing normalization without
      changing the existing payload values.
- [x] Test memberships, renames, empty lists, collisions, and lookup failures
      in both payload paths. Preserve existing behavior elsewhere.

### 2. Manual update and adoption

- [x] Verify Update Lit Note previews collection additions, removals, and
      renames, including empty membership, without affecting personal properties.
- [x] Revalidate the Zotero data and note before applying; cancellation and
      concurrent edits must not silently overwrite changes.
- [x] Review divergent existing values before adopting them as Zotero-managed;
      never guess an ambiguous or legacy item association.
- [x] Test preview, cancellation, stale data, adoption, and existing key and
      attachment review behavior.

### 3. Startup collection synchronization

Changes: Companion and Saver. Impact peer: each other; verified by final impact
runs in both checkouts.

Automatic scans now backfill a missing `zotero_library_uri` only after a unique
active match is rechecked across accessible libraries. Ambiguous or missing
matches are left untouched. Both `zotero_tags` and `zotero_collections` remain
present as lists, including when empty.

Live diagnosis confirmed the one-time repair used the plugin ID instead of the
registered installation directory. Collection baselines and their conflict
reviews have since been removed: supplied Zotero collection data overwrites
the corresponding note property, while omitted data preserves it. Existing
missing Zotero list properties are repaired through Obsidian's frontmatter API.
Attachment-preservation records are not collection baselines. Their migration
out of note frontmatter is tracked in Stage 5.

- [x] Extend the cross-plugin automatic-sync contract and plan validation;
      missing data from an older peer is not an empty collection list.
- [x] Compare associated notes at startup, backfill missing library identities
      only after unique matches are rechecked, and preserve pause, retry,
      recovery, and link-repair safeguards. Live recheck confirmed the managed
      Bike change synced without approval.
- [x] Remove collection baselines and conflict reviews. Zotero-owned collection
      data overwrites the matching note property; missing collection data does
      not erase it. Repair missing `zotero_tags` and `zotero_collections`
      through Obsidian's frontmatter API, using `[]` when empty.
- [x] Verify Regen Citation Key confirmation persists after reloading the Zotero
      item; cancellation preserves the saved key.
- [x] Preserve paused checks, manual checks, recovery, retries, and startup-scan
      scheduling, including draining reviews on a retryable busy scan.
- [x] Test old databases, adoption, stale plans, peer compatibility, paused
      checks, disconnection, recovery, and unrelated note content.

### 4. In-session collection changes

- [x] Detect item membership changes and collection renames and deletions.
      Coalesce notifications and safely re-read current item and collection
      state through the existing full-note reconciliation scan.
- [x] Defer a follow-up scan until active reconciliation finishes; use the
      existing scan handshake and review queue so Saver can serialize with
      pending reviews and retry busy starts.
- [x] Reconcile missed changes through the existing full scan on reconnect or
      restart.
- [x] Test event bursts, changed collection data, active scans, paused checks,
      offline recovery, and manual checks while automatic checks are paused.

### 5. Citation keys and attachments

- [x] Use current Zotero attachment identities and vault-relative links rather
      than a permanent attachment-history snapshot or absolute paths in notes.
      Old databases and notes without stored history must remain safe to use.
- [x] Stop relying on preservation frontmatter and clean existing properties
      only after preserving safe handling of differing files, shared references,
      interrupted work, and existing archives. Keep a machine-local inventory
      of existing archive information before removing it from notes; do not
      delete files as cleanup.
- [x] Detect direct filename edits, Zotero rename-button changes, and attachment
      moves accompanying citation-key edits. Match by attachment item key, not
      extension or filename; replacement can create a new key.
- [x] Show Zotero changes already made separately from proposed note repairs.
      Do not silently consolidate files or infer ambiguous moves.
- [x] When both applications already link to the same non-empty attachment,
      automatically remove extra Obsidian attachment links to missing or
      zero-byte targets. Recheck targets before writing; remove links only,
      never files. These cleanup-only differences do not require review.
- [x] Automatically follow citation-key changes from Zotero's field or Regen
      Citation Key for a uniquely associated library/item: update the note's
      citekey, filename, and managed attachments without key-choice, rename,
      or marker-adoption reviews. Preserve personal content and metadata.
      Retarget body/page links using verified attachment-item moves. Block an
      automatic citation-key change when the item has file attachments but
      `zoteroChanges` is absent, because unknown old paths may have links
      elsewhere in the vault. Also block when a missing managed old attachment
      is not covered by a supplied verified move; a unique generated filename
      alone does not authorize vault-wide link changes. Do not delete files,
      guess arbitrary attachment names, or bypass identity/collision checks.
      Interrupted automatic updates use the same rules.
- [x] Journal multi-step work; report partial outcomes and require review when
      history, links, or identities are uncertain.
- [x] Test multiple PDFs, meaningful names, collisions, missing files, key
      changes, legacy preservation properties, interruption, recovery, and
      preserved note content.

### 6. Release readiness

- [x] Update both plugins' documentation and protocol descriptions.
- [x] Run required checks and builds in the original checkouts, verify runtime
      artifacts, and install the verified companion XPI after backing it up.
- [ ] Manually test an old library, existing notes, collection changes,
      multiple attachments, offline recovery, and citation-key changes.
- [ ] Document flattened names, external links, third-party schemes, and
      non-atomic operations as limitations.

## Decisions to confirm before affected stages

- Should empty Zotero membership retain `zotero_collections` as `[]`?
  Recommended default: yes. (Confirmed.)
- Should normalized name collisions be warned about while retaining the flat
  format, without encoding hierarchy? Recommended default: yes. (Confirmed.)
- Should divergent manual values use a reviewed batch that cancels before writes,
  while unexpected apply-time failures may leave partial writes? Recommended
  default: yes. (Confirmed.)
- Should Zotero-owned collection metadata overwrite the corresponding note
  property when supplied? Confirmed. Do not retain collection baselines or
  collection conflict reviews. Preserve missing-data, identity, pause, retry,
  recovery, link-repair, and attachment-preservation safeguards.
- Attachment identities come from Zotero. Keep durable history machine-local,
  not in notes or shared configuration. Record verified item-key paths before
  edits where possible, and retain them until Saver confirms a complete update
  or an explicit link-checked skip with a matching fresh Zotero snapshot.
  Keep user files safe when history is absent.
- Do not pair unmatched note and Zotero attachments by filename or extension
  alone. Without a verified attachment item-key match, show the difference for
  review rather than automatically repairing the note link.
- Confirmed exception: when both applications already link to the same
  verified non-empty file, trust that shared attachment and remove extra
  Obsidian attachment links whose targets are missing or zero-byte. Preserve
  non-empty extras and require the existing review for other mismatches.
  Unrelated missing indexed targets must not block consolidation; the actual
  duplicate, survivor, and Zotero files still require strict verification.
- Reuse Obsidian's cached references and link resolution, deduplicate checks
  within each reconciliation, and scan sharing references once for all
  duplicate candidates. Do not retain verification caches across operations;
  revalidate cleanup targets before writes and files after byte comparison.
- Keep live reconciliation responsive: debounce notifications for 100 ms,
  require item/attachment snapshots to remain unchanged for 500 ms, and retry
  at that deadline instead of waiting for the 3-second offline retry interval.
  Verified automatic library/item associations follow Zotero's key without a
  library-wide lookup of the old Obsidian key. Manual choices and legacy
  identities retain citation-key checks; prepared plans remain revalidated.
  Prioritize notified identities before broad backfill and scanning while
  preserving the complete association index, recovery journal, duplicate
  checks, and fallback full scan. In-flight applies are not canceled. A neutral
  progress notice covers eligible active work, not blocked or offline work.
  Saver opens and creates by verified item identity and refuses to guess while
  literature-note indexing is incomplete. Attachment repair reads Markdown
  bodies only for indexed candidates, but still scans Canvas files; external
  and unindexed references cannot be guaranteed.
- In-session notifications must not clear existing reviews or resend every
  unchanged note to Saver. Compare fresh indexed note metadata and current
  Zotero payloads against the session's prior unchanged-input decisions.
  Native item notifications invalidate the owning regular item's decision,
  including attachment changes with otherwise identical payload fields;
  unresolved or deleted items fall back to a full recheck. Note association
  changes also invalidate decisions, so new duplicates cannot bypass checks.
  Startup, manual scans, and Obsidian-session changes still run full scans.
  File verification and prepared-plan revalidation remain operation-local.
- Before removing existing preservation properties, retain their archive
  information in a machine-local inventory. Do not delete archived files.
- Shared settings and note references must work across machines and operating
  systems without absolute paths. Machine-local directory settings and temporary
  recovery data are distinct from shared configuration.
- Which dates should note creation and modification properties represent?
  Recommended default: the Obsidian note lifecycle; use separately named
  properties for Zotero dates if needed. (Not yet confirmed.)

## Working notes

Update this document at stage boundaries or when decisions change. Record the
current state, next step, blockers, and material decisions here; avoid duplicating
session logs or routine command output.
