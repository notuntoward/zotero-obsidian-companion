# Zotero Obsidian Companion

[![Build](https://github.com/notuntoward/zotero-obsidian-companion/actions/workflows/build.yml/badge.svg)](https://github.com/notuntoward/zotero-obsidian-companion/actions/workflows/build.yml)
[![CodeQL](https://github.com/notuntoward/zotero-obsidian-companion/actions/workflows/codeql.yml/badge.svg)](https://github.com/notuntoward/zotero-obsidian-companion/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://github.com/notuntoward/zotero-obsidian-companion/actions/workflows/scorecard.yml/badge.svg)](https://github.com/notuntoward/zotero-obsidian-companion/actions/workflows/scorecard.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/notuntoward/zotero-obsidian-companion/badge)](https://securityscorecards.dev/viewer/?uri=github.com/notuntoward/zotero-obsidian-companion)

Zotero 10 plugin that pairs with the [Perplexity Saver](https://github.com/notuntoward/obsidian-perplexity-saver) Obsidian plugin.

It creates literature notes from Zotero items and shows a non-tag indicator for associated Obsidian notes.

## Zotero and Obsidian setup

For complete Obsidian and Zotero setup, including citation keys, attachments, ZotMoov, and linked attachment paths, see [Zotero and Obsidian setup](https://github.com/notuntoward/obsidian-perplexity-saver#zotero-and-obsidian-setup) in the Perplexity Saver README.

### Moving to a new computer

1. Sync the Obsidian vault, including its linked attachment files, to the new
   computer. Zotero data sync transfers attachment items and their keys, but
   [does not transfer linked files](https://www.zotero.org/support/attaching_files#linked_files).
   Stored files require Zotero file sync or a separate backup.
2. Install Zotero 10, sign in to the same Zotero account, and let the library
   sync. Open the synced vault in Obsidian and enable Perplexity Saver; install
   and enable the companion in Zotero. Follow the
   [setup guide](https://github.com/notuntoward/obsidian-perplexity-saver#zotero-and-obsidian-setup)
   for optional tools and plugin settings.
3. In Zotero's **Settings -> Advanced -> Files and Folders**, set the linked
   attachment base directory to the corresponding local folder inside the open
   vault. Its absolute location can differ on each computer; relative attachment
   paths and the vault-relative literature notes folder should remain the same.
   The companion checks the base directory against the open vault and warns if
   it is outside or cannot be checked.
4. With both apps running, run **Check all literature notes against Zotero
   again** in Obsidian and wait for completion. Address any **Zotero reviews**;
   the absence of the status entry alone does not prove a check ran. Open a
   representative note and its attachment in both apps.

If a file is missing, first confirm the correct vault is open, vault sync has
finished, the base directory points to the corresponding folder, and the Zotero
library has synced. Fix those settings or restore the missing file, then run the
check again. Review ambiguous or differing files rather than guessing which to
replace; back up the vault and Zotero data before repairs. Zotero's
[linked-file troubleshooting](https://www.zotero.org/support/kb/missing_linked_file)
explains how to correct paths configured on another computer.

Plugin-created preservation archives are local to the computer that created
them and are not Zotero-synced attachments. They are not required to open
correctly linked vault files, but may contain an original or snapshot resources;
keep them until their contents have been reviewed. Do not put Zotero's entire
data directory in a synced folder.

## Acknowledgements

This plugin was heavily inspired by [MarkDB-Connect](https://github.com/daeh/zotero-markdb-connect).

## Installation

1. Go to the [Releases](https://github.com/notuntoward/zotero-obsidian-companion/releases) page and download the latest `.xpi` file. (Or build it yourself, see below).
2. Open Zotero and go to **Tools -> Plugins**.
3. Click the gear icon in the top right corner and select **Install Plugin From File...**.
4. Select the downloaded `.xpi` file.
5. Restart Zotero when prompted.

## Commands & Usage

All commands are accessed by right-clicking any item in your Zotero library and expanding the **Obsidian** menu:

- **Create Lit Note:** Extracts the Zotero item's metadata, abstract, authors, and notes, and sends them to Obsidian. Titles containing `|` are reviewed and corrected in Zotero first; individual items can be skipped. If a note already exists, Obsidian asks what to do.
- **Open Lit Note:** Tells Obsidian to instantly jump to the literature note corresponding to this Zotero item (based on the citekey). If the note is missing and its Zotero title contains `|`, use **Create Lit Note** to review the title first.
- **Update Lit Note:** Previews and refreshes the selected existing notes' Zotero metadata, citation keys, and attachment links in Obsidian.
- **Sync Has-note Indicators:** Refreshes the Obsidian literature note column. It also refreshes automatically on startup, after creating a note, and periodically while both apps are open.
- **Regen Citation Key:** Uses Better BibTeX to propose a citation key for the selected item(s), which you can edit before saving.
- **Copy Zotero Item Key:** Copies the selected item's Zotero item key (one key per line for multiple items) to the clipboard.
- **Toggle Left/Right Pane:** Quickly toggles Zotero's left and right sidebars for focused reading.

Citation-key and attachment changes, plus Zotero collection membership
changes, renames, and deletions, are reconciled automatically when both plugins
are running, unless automatic checks are paused in Zotero's Obsidian settings.
Reviews wait in Obsidian's **Zotero reviews** status-bar entry until selected;
Zotero must be running to prepare a review. For setup, confirmation prompts,
preserved fields, and limitations, see
[Updating existing literature notes](https://github.com/notuntoward/obsidian-perplexity-saver#updating-existing-literature-notes).

When Zotero collection data is available, it replaces the note's
`zotero_collections` value, including with an empty list. Missing collection
data from an older companion preserves the existing value.
If Zotero cannot read a collection for an item, note creation and updates stop
instead of saving an incomplete collection list.

If a response is lost after reconciliation may have changed an item or note, the companion checks the current state on startup. Interrupted automatic attachment work retains its original paths for recovery and replanning without an attachment review. Other unresolved interrupted operations may require attention in **Zotero reviews**.

On startup and when Zotero's Linked Attachment Base Directory changes, the companion checks it against the open Obsidian vault and retries if Obsidian is unavailable. The connection warning closes when the Saver server becomes available, or after 30 seconds if it remains unavailable. The base directory resolves relative linked-file paths; it does not apply to stored attachments or move files. A directory outside the vault does not necessarily mean every linked file is outside it.

For eligible existing notes, the companion automatically links Zotero to a matching nonempty note attachment, even if the old Zotero file is missing, or copies unmatched Zotero files to unused vault filenames and links them in both apps. Stored originals and their snapshot resources are verified and archived under `obsidian-companion-attachment-archive` in Zotero's data directory, outside its `storage` folder. The companion keeps archive and former storage paths in its machine-local Zotero preferences, not literature-note frontmatter. After Zotero connects, Saver can list them with **List preserved Zotero attachment files**; its generated report contains machine-specific paths. The original Zotero item goes to Trash and may count against the Zotero storage quota until the Trash is emptied and sync completes; the archive uses local disk space, not Zotero synced storage. Missing originals are not reported as preserved. Remaining resources from a missing original's storage folder are archived and recorded separately as a resource-only archive, after checking other Zotero references. The plugins recheck the plan before changing files. Zotero group-library attachments are not converted to linked files. If the base directory is invalid, automatic attachment reconciliation stops with a persistent warning.

On startup, unless automatic checks are paused, the companion records existing preservation properties locally before Saver removes them from notes directly inside the configured literature-note folder. It checks the saved records and rechecks each note before removal; changed or failed notes are retried. This migration does not delete attachment files. Keep a vault and Zotero profile backup before migrating. An unavailable companion or inventory makes the preserved-files report incomplete.

If multiple Obsidian notes claim the same Zotero item, the companion sends the requested item to Saver for a read-only explanation with links to all matching notes. Saver opens the matching notes side by side and can merge them into the note you keep; Saver requests the item recheck automatically once only one note matches. When a merged note belonged to a different Zotero item and you chose to remove it, the companion moves that item to the Zotero trash and reports the result to Saver. Saver's **Check all literature notes against Zotero again** command makes the companion repeat its startup check without a restart. Bulk note updates still require one unambiguous matching note.

When Zotero reports notes whose items cannot be matched, click a note name to open it in Obsidian. Literature notes without an item key appear in Obsidian's **Zotero reviews**; open the note, add a verified key, and run **Check all literature notes against Zotero again**. Both plugins must be updated; if a note has moved or its Zotero item key has changed, run the check again.

Startup finishes previously queued review updates before retrying a busy initial review scan, including while automatic checks are paused. Waiting for those updates is not a scan failure.

Startup does not repair pre-existing attachment link-mode sync conflicts. Those records remain untouched for manual resolution in Zotero and do not block citation-key or multiple-note reviews, even while Zotero sync is active. The companion's ready notice appears only after the initial review scan has completed and replaces any earlier scan-failure notice; opening another Zotero window does not create another startup notice. Readiness does not mean that Zotero's own sync errors have been resolved.

If an earlier sync-state recovery attempt created `obsidian-companion-attachment-archive/sync-recovery.json`, keep that journal and its archives for later inspection. Startup does not process it. A successful companion build or completed note-review scan does not establish that Zotero's native sync warning is resolved.

If Zotero cannot check whether other attachments reference the originals, the companion can copy linked files into the vault while preserving the originals. It stops stored-file replacement if references cannot be checked or another Zotero attachment references the storage folder. A different existing destination is not overwritten; a new name is used when possible. Saver reports the result; verify references before manually deleting an original.

## Settings Configuration

Configure settings in Zotero via **Edit -> Settings -> Obsidian**:

- **Keyboard Shortcuts:** Assign custom hotkeys to Create Lit Note, Open Lit Note, Sync Has-note Indicators, Toggle Panes, Regen BibTeX Key, and Copy Zotero Item Key.
- **Literature note checks:** **Pause automatic Zotero and Obsidian checks** stops new automatic consistency scans. A scan already in progress finishes first. Zotero still recovers interrupted updates and processes existing reviews. Use **Check all literature notes against Zotero again** in Obsidian for a manual check while paused, or turn the setting off to resume automatic checks. Pausing can leave citation-key, identity and attachment differences undiscovered. Obsidian hides the review status when nothing needs attention; its absence does not prove a check ran or Zotero is connected. If a manual check does not start, verify that Zotero and the updated companion are running.
- This setting does not stop has-note indicator syncing or linked-attachment base-directory validation.
- **Literature note indicator:** Choose a diamond swatch for dark gold (default), gold, magenta, brown, or crimson. In the Zotero item list, enable **Obsidian literature note** in the column picker, then drag its header to the desired position and resize it. Zotero puts item icons and expand controls in the first column, so allow room for those if the indicator is first; the marker is centered in the remaining space.
  - A filled diamond indicates a unique note with matching Zotero library URI and item key. Zotero stores the last complete identity snapshot locally; while Obsidian is unavailable or has not yet been checked, a hollow diamond shows a last-known match that may be stale. After the first successful check the snapshot is available across restarts. `?` indicates unavailable, legacy, or ambiguous information; without a snapshot all items are unknown. When an older note has no item key, unmatched items remain unknown until it is identified. No indicator is stored as a Zotero tag.
- **Zotero Interface:**
  - **Show pane toggling commands on context menu:** Shows or hides the Toggle Left/Right Pane options in the right-click menu.

## Building from Source

The Husky commit-message and push hooks delegate attribution checks to the
chezmoi-managed hooks under `~/.config/kilo/hooks`. Install them from
[kilo-dotfiles](https://github.com/notuntoward/kilo-dotfiles) before committing
or pushing; missing policy files fail closed. The existing lint-staged
pre-commit hook remains unchanged.

This plugin is built using the [Zotero Plugin Toolkit](https://github.com/windingwind/zotero-plugin-toolkit) framework.

```bash
# 1. Clone the repository
git clone https://github.com/notuntoward/zotero-obsidian-companion.git
cd zotero-obsidian-companion

# 2. Install dependencies (requires Node.js 18+)
npm install

# 3. Compile and package the plugin
npm run build
```

This command automatically bundles the plugin into a `.xpi` file. All build
output goes to the `build/` directory at the project root.

1. Navigate to the generated `build/` directory inside the project folder.
2. You will find the newly built `obsidian.xpi` (alongside `update.json` and the unpacked `addon/` directory).
3. Open Zotero, go to **Tools -> Plugins**.
4. Click the gear icon (top right) -> **Install Plugin From File...** and select the `.xpi` file.
