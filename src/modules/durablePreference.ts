declare const Zotero: any;

export function writeDurablePreference(
  preference: string,
  value: string,
  failureMessage: string,
  clearMissingOnFailure = false,
): void {
  let services = (globalThis as any).Services;
  if (!services) {
    try {
      services = (globalThis as any).ChromeUtils?.importESModule(
        "resource://gre/modules/Services.sys.mjs",
      )?.Services;
    } catch (error) {
      throw new Error(
        `${failureMessage}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  if (typeof services?.prefs?.savePrefFile !== "function")
    throw new Error(`${failureMessage}.`);
  let previous: unknown;
  try {
    previous = Zotero.Prefs.get(preference, true);
  } catch (error) {
    throw new Error(
      `${failureMessage}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  try {
    Zotero.Prefs.set(preference, value, true);
    services.prefs.savePrefFile(null);
  } catch (error) {
    try {
      if (
        clearMissingOnFailure &&
        (previous === undefined || previous === null)
      )
        Zotero.Prefs.clear(preference, true);
      else Zotero.Prefs.set(preference, previous ?? "", true);
      services.prefs.savePrefFile(null);
    } catch (rollbackError) {
      throw new Error(
        `${failureMessage}: ${error instanceof Error ? error.message : String(error)}; rollback failed: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
      );
    }
    throw new Error(
      `${failureMessage}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
