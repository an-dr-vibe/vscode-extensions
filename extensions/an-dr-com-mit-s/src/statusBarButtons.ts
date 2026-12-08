import * as vscode from "vscode";

import { Config } from "@/config";
import { EXTENSION_ID, getCommandId } from "@/constant/const";

type Operation = "fetch" | "pull" | "push";

const BUTTONS: ReadonlyArray<{ operation: Operation; icon: string; tooltip: () => string }> = [
  { operation: "fetch", icon: "$(sync)", tooltip: () => vscode.l10n.t("Fetch from Remote(s)") },
  { operation: "pull", icon: "$(arrow-down)", tooltip: () => vscode.l10n.t("Pull Current Branch") },
  { operation: "push", icon: "$(arrow-up)", tooltip: () => vscode.l10n.t("Push Current Branch") }
];

/**
 * Fetch, pull and push buttons beside the Commits status bar item, running the
 * same commands as the palette and the Source Control title bar. Each shows
 * only while a repository is open and its `statusBarButtons.*` setting is on.
 */
export class StatusBarButtons implements vscode.Disposable {
  private readonly items: Array<{ operation: Operation; item: vscode.StatusBarItem }>;
  private hasRepos = false;

  constructor(private readonly config: Config) {
    // Priority just below the main item (1) keeps the buttons to its right.
    this.items = BUTTONS.map(({ operation, icon, tooltip }, index) => {
      const item = vscode.window.createStatusBarItem(
        `${EXTENSION_ID}.${operation}`,
        vscode.StatusBarAlignment.Left,
        0.9 - index * 0.01
      );
      item.name = tooltip();
      item.text = icon;
      item.tooltip = tooltip();
      item.command = getCommandId(operation);
      return { operation, item };
    });
  }

  public setHasRepos(hasRepos: boolean) {
    this.hasRepos = hasRepos;
    this.refresh();
  }

  public refresh() {
    for (const { operation, item } of this.items) {
      if (this.hasRepos && this.config.statusBarButton(operation)) {
        item.show();
      } else {
        item.hide();
      }
    }
  }

  public dispose() {
    for (const { item } of this.items) {
      item.dispose();
    }
  }
}
