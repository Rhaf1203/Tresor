import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { ask } from "@tauri-apps/plugin-dialog";

export async function checkForUpdate(): Promise<void> {
  try {
    const update = await check();
    if (!update?.available) return;

    const yes = await ask(
      `Version ${update.version} is available.\n\n${update.body ?? ""}\n\nInstall now? The app will restart automatically.`,
      { title: "Tresor Update Available", kind: "info" },
    );

    if (yes) {
      await update.downloadAndInstall();
      await relaunch();
    }
  } catch {
    // Non-fatal — update check failure should never interrupt the user
  }
}
