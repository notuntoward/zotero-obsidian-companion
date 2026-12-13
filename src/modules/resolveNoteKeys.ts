import { enumerateZoteroAttachmentPaths } from "./attachmentReferences";
import { getCiteKey, getItemPayload, getSyncPayload } from "./obsidianPayload";
import { postToObsidian } from "./obsidianConnection";
import { checkCitationKey } from "./citationKeyCheck";
import {
  requireCertainResponse,
  UncertainReviewError,
} from "./reviewTransport";
import type { CitationKeyCheck, ZoteroItemPayload } from "./obsidianPayload";

declare const Zotero: any;

interface Pair {
  item: any;
  payload: {
    citekey: string;
    itemkey?: string;
    libraryURI?: string;
    citationKeyCheck?: CitationKeyCheck;
    zoteroChanges?: ZoteroItemPayload["zoteroChanges"];
  };
}

interface Result {
  citekey: string;
  status: string;
  error?: string;
  noteCitekey?: string;
  deferUntilChanged?: boolean;
  outcomeUncertain?: boolean;
  expectedZoteroKey?: string;
  token?: string;
  needsAttachmentCheck?: boolean;
  attachmentRenameLinksChecked?: boolean;
}

export async function resolveNoteKeyChoices(
  action: "sync" | "update" | "review-sync",
  pairs: Pair[],
  response: {
    results?: Result[];
    error?: string;
    connectionError?: boolean;
    outcomeUnknown?: boolean;
  },
): Promise<Result[]> {
  requireCertainResponse(response);
  if (
    !Array.isArray(response?.results) ||
    response.results.length !== pairs.length
  ) {
    const message =
      response?.error || "Obsidian returned an incomplete sync result.";
    if (action === "review-sync") throw new UncertainReviewError(message);
    throw new Error(message);
  }
  if (
    response.results.some((entry) => !entry || typeof entry.status !== "string")
  ) {
    if (action === "review-sync")
      throw new UncertainReviewError(
        "Obsidian returned a malformed review result.",
      );
    throw new Error("Obsidian returned a malformed sync result.");
  }
  const results = [...response.results];
  for (let index = 0; index < results.length; index++) {
    let choice = results[index];
    if (choice.status !== "set-zotero-key" && choice.status !== "prepared")
      continue;
    const { item, payload } = pairs[index];
    let planCheck = payload.citationKeyCheck;
    let zoteroChanges = payload.zoteroChanges;
    let mayHaveChanged = false;
    try {
      if (choice.status === "set-zotero-key") {
        const key = choice.noteCitekey;
        if (
          !key ||
          !planCheck ||
          planCheck.citekey !== key ||
          !choice.token ||
          choice.expectedZoteroKey !== payload.citekey ||
          item.key !== payload.itemkey ||
          Zotero.URI.getLibraryURI(item.libraryID) !== payload.libraryURI
        ) {
          throw new Error(
            "The requested Zotero item or citation key does not match the original request.",
          );
        }
        await item.reload();
        if ((await getCiteKey(item)) !== choice.expectedZoteroKey) {
          throw new Error(
            "Zotero's citation key changed while the decision was pending; retry.",
          );
        }
        const current =
          action !== "update"
            ? await getSyncPayload(item)
            : await getItemPayload(item);
        current.citationKeyCheck = await checkCitationKey(item, key);
        if (
          JSON.stringify(current.citationKeyCheck) !== JSON.stringify(planCheck)
        ) {
          throw new Error(
            "Zotero citation-key matches changed while the decision was pending; retry.",
          );
        }
        const verified = await postToObsidian({
          action: "validate-zotero-key",
          token: choice.token,
          data: [current],
        });
        requireCertainResponse(verified);
        if (
          action === "review-sync" &&
          (!Array.isArray(verified?.results) || verified.results.length !== 1)
        )
          throw new UncertainReviewError(
            "Obsidian returned an incomplete verified response.",
          );
        if (
          action === "review-sync" &&
          verified?.results?.[0]?.status !== "error" &&
          (verified?.results?.[0]?.status !== "skipped" ||
            verified.results[0]?.noteCitekey !== key)
        )
          throw new UncertainReviewError(
            "Obsidian returned a malformed verification result.",
          );
        if (
          !Array.isArray(verified?.results) ||
          verified.results.length !== 1 ||
          verified.results[0]?.status !== "skipped" ||
          verified.results[0]?.noteCitekey !== key
        ) {
          throw new Error(
            verified?.results?.[0]?.error ||
              "The note changed before Zotero could be updated; retry.",
          );
        }
        if ((await getCiteKey(item)) !== choice.expectedZoteroKey) {
          throw new Error(
            "Zotero's citation key changed while the decision was pending; retry.",
          );
        }
        const finalCheck = await checkCitationKey(item, key);
        if (JSON.stringify(finalCheck) !== JSON.stringify(planCheck)) {
          throw new Error(
            "Zotero citation-key matches changed before saving; retry.",
          );
        }
        if ((await getCiteKey(item)) !== choice.expectedZoteroKey) {
          throw new Error(
            "Zotero's citation key changed before saving; retry.",
          );
        }
        const beforeSave = await getSyncPayload(item);
        if (
          JSON.stringify(beforeSave.attachments) !==
          JSON.stringify(current.attachments)
        ) {
          throw new Error("Zotero attachments changed before saving; retry.");
        }
        mayHaveChanged = true;
        item.setField("citationKey", key);
        await item.saveTx({ skipDateModifiedUpdate: true });
        await item.reload();
        if ((await getCiteKey(item)) !== key) {
          throw new Error(
            "Zotero did not retain the selected citation key. Check Better BibTeX and retry.",
          );
        }

        let previous = await getSyncPayload(item);
        let stable = false;
        for (let attempt = 0; attempt < 5; attempt++) {
          await Zotero.Promise.delay(2000);
          const current = await getSyncPayload(item);
          if (current.citekey !== key) {
            throw new Error(
              "Zotero's citation key changed again after it was saved. No note changes were made.",
            );
          }
          if (
            JSON.stringify(current.attachments) ===
            JSON.stringify(previous.attachments)
          ) {
            stable = true;
            break;
          }
          previous = current;
        }
        if (!stable) {
          throw new Error(
            "Zotero attachments are still changing; the note was not updated. Retry after they settle.",
          );
        }
        const fresh =
          action !== "update"
            ? await getSyncPayload(item)
            : await getItemPayload(item);
        if (
          fresh.citekey !== key ||
          fresh.itemkey !== payload.itemkey ||
          fresh.libraryURI !== payload.libraryURI ||
          JSON.stringify(fresh.attachments) !==
            JSON.stringify(previous.attachments)
        ) {
          throw new Error(
            "Zotero changed while preparing the update; the note was not updated. Retry.",
          );
        }
        const oldAttachments = new Map(
          (beforeSave.attachments ?? [])
            .filter((attachment) => attachment.itemkey && attachment.path)
            .map((attachment) => [attachment.itemkey, attachment.path]),
        );
        zoteroChanges = {
          previousCitekey: choice.expectedZoteroKey,
          attachmentMoves: (fresh.attachments ?? []).flatMap((attachment) => {
            const oldPath =
              attachment.itemkey && oldAttachments.get(attachment.itemkey);
            return oldPath &&
              attachment.itemkey &&
              attachment.path &&
              oldPath !== attachment.path
              ? [
                  {
                    itemkey: attachment.itemkey,
                    from: oldPath,
                    to: attachment.path,
                  },
                ]
              : [];
          }),
        };
        fresh.zoteroChanges = zoteroChanges;
        const continued = await postToObsidian({ action, data: [fresh] });
        requireCertainResponse(continued);
        if (
          action === "review-sync" &&
          (!Array.isArray(continued?.results) || continued.results.length !== 1)
        )
          throw new UncertainReviewError(
            "Obsidian returned an incomplete continued response.",
          );
        if (
          !Array.isArray(continued?.results) ||
          continued.results.length !== 1 ||
          continued.results[0].status === "set-zotero-key"
        ) {
          throw new Error(
            "Obsidian did not complete reconciliation. Retry after checking both apps.",
          );
        }
        choice = continued.results[0];
        planCheck = undefined;
      }
      if (choice.status === "prepared") {
        if (!choice.token)
          throw new Error("Obsidian did not provide an update plan.");
        const zoteroAttachmentPaths = choice.needsAttachmentCheck
          ? await enumerateZoteroAttachmentPaths()
          : undefined;
        const fresh =
          action !== "update"
            ? await getSyncPayload(item)
            : await getItemPayload(item);
        if (
          fresh.itemkey !== payload.itemkey ||
          fresh.libraryURI !== payload.libraryURI
        ) {
          throw new Error(
            "The Zotero item identity changed; no note changes were made.",
          );
        }
        if (planCheck) fresh.citationKeyCheck = planCheck;
        if (zoteroChanges) fresh.zoteroChanges = zoteroChanges;
        mayHaveChanged = true;
        const applied = await postToObsidian({
          action: "apply-sync",
          token: choice.token,
          data: [fresh],
          ...(zoteroAttachmentPaths ? { zoteroAttachmentPaths } : {}),
        });
        requireCertainResponse(applied);
        if (
          action === "review-sync" &&
          (!Array.isArray(applied?.results) || applied.results.length !== 1)
        )
          throw new UncertainReviewError(
            "Obsidian returned an incomplete applied response.",
          );
        if (
          !Array.isArray(applied?.results) ||
          applied.results.length !== 1 ||
          ![
            "updated",
            "skipped",
            "missing",
            "error",
            "pending-review",
            "attachment-error",
          ].includes(applied.results[0].status)
        ) {
          throw new Error(
            "Obsidian did not complete the prepared update; check the note and retry.",
          );
        }
        choice = applied.results[0];
      }
      if (mayHaveChanged && choice.status === "error") {
        choice = {
          ...choice,
          outcomeUncertain: true,
          error: `${choice.error || "Reconciliation failed."} Check both apps before retrying; reconciliation may be partial.`,
        };
      }
      results[index] = choice;
    } catch (error) {
      if (error instanceof UncertainReviewError) throw error;
      results[index] = {
        citekey: payload.citekey,
        status: "error",
        ...(mayHaveChanged ? { outcomeUncertain: true } : {}),
        error: `${mayHaveChanged ? "Check both apps before retrying; reconciliation may be partial" : "Resolve the problem and retry; reconciliation stopped before applying changes"}: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
  return results;
}
