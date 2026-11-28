import {
  startNoteIndicators,
  stopNoteIndicators,
} from "./modules/noteIndicators";
import { registerItemMenu } from "./modules/menu";
import { getString, initLocale } from "./utils/locale";
import { registerPrefsScripts } from "./modules/preferenceScript";
import { createZToolkit } from "./utils/ztoolkit";
import { registerHotkeys } from "./modules/hotkeys";
import {
  requestCollectionRescan,
  startAutoSync,
  stopAutoSync,
} from "./modules/autoSync";
import {
  startCollectionChangeMonitor,
  stopCollectionChangeMonitor,
} from "./modules/collectionChangeMonitor";
import {
  startAttachmentBaseMonitor,
  stopAttachmentBaseMonitor,
} from "./modules/attachmentBaseMonitor";

async function onStartup() {
  await Promise.all([
    Zotero.initializationPromise,
    Zotero.unlockPromise,
    Zotero.uiReadyPromise,
  ]);

  initLocale();

  await Zotero.PreferencePanes.register({
    pluginID: addon.data.config.addonID,
    src: rootURI + "content/preferences.xhtml",
    label: getString("prefs-title"),
    image: `chrome://${addon.data.config.addonRef}/content/icons/settings-icon.svg`,
  });

  await Promise.all(
    Zotero.getMainWindows().map((win) => onMainWindowLoad(win)),
  );

  // Registered once for the whole app; Zotero's native menu API handles all
  // main windows and removes the menu automatically on shutdown.
  registerItemMenu();

  startAttachmentBaseMonitor();
  startAutoSync();
  startCollectionChangeMonitor(requestCollectionRescan);
  startNoteIndicators();
}

async function onMainWindowLoad(win: Window): Promise<void> {
  addon.data.ztoolkit = createZToolkit();

  // @ts-ignore This is a moz feature
  win.MozXULElement.insertFTLIfNeeded(
    `${addon.data.config.addonRef}-mainWindow.ftl`,
  );

  registerHotkeys();
}

async function onMainWindowUnload(_win: Window): Promise<void> {
  ztoolkit.unregisterAll();
}

function onShutdown(): void {
  addon.data.alive = false;
  stopNoteIndicators();
  stopCollectionChangeMonitor();
  stopAttachmentBaseMonitor();
  stopAutoSync();
  ztoolkit.unregisterAll();
  // @ts-ignore - Plugin instance is not typed
  delete Zotero[addon.data.config.addonInstance];
}

async function onPrefsEvent(type: string, data: { [key: string]: any }) {
  switch (type) {
    case "load":
      registerPrefsScripts(data.window);
      break;
    default:
      return;
  }
}

export default {
  onStartup,
  onShutdown,
  onMainWindowLoad,
  onMainWindowUnload,
  onPrefsEvent,
};
