import type { GitChangeCounts } from "@an-dr/commits-core-protocol/models";
import * as vscode from "vscode";

import { EXTENSION_ID } from "@/constant/const";
import { attachGraphSurface, GraphServices, graphWebviewOptions } from "@/extension/graphSurface";

/** Id of the Commits view in its own Activity Bar container, as package.json declares it. */
export const SIDEBAR_VIEW_ID = `${EXTENSION_ID}.sidebar`;

/**
 * Registers the Commits sidebar: a source-control page for the selected
 * repository with its branches, the graph of the checked-out branch, and the
 * changes to stage and commit. It runs on the same message handlers as the
 * graph tab, so every Git action behaves identically in both.
 */
export function registerSidebar(services: GraphServices) {
  const provider: vscode.WebviewViewProvider = {
    resolveWebviewView(view) {
      view.webview.options = graphWebviewOptions(services.extensionPath);
      // The Activity Bar icon carries the working-tree change count, so
      // uncommitted work shows even while the sidebar is closed.
      const showBadge = (counts: GitChangeCounts) => {
        view.badge = changeBadge(counts);
      };
      showBadge(services.gitStatusMonitor.getStatus().counts);
      const badgeSubscription = services.gitStatusMonitor.onDidChangeStatus((status) =>
        showBadge(status.counts)
      );
      view.onDidDispose(() => badgeSubscription.dispose());
      attachGraphSurface(
        {
          webview: view.webview,
          get visible() {
            return view.visible;
          },
          onDidChangeVisibility: (listener) => view.onDidChangeVisibility(listener),
          onDidDispose: (listener) => view.onDidDispose(listener)
        },
        services,
        "sidebar"
      );
    }
  };
  return [
    vscode.window.registerWebviewViewProvider(SIDEBAR_VIEW_ID, provider, {
      // The page holds its scroll positions, folded sections and draft message;
      // a hidden sidebar would otherwise rebuild them all on every return.
      webviewOptions: { retainContextWhenHidden: true }
    })
  ];
}

/** The badge for a working tree's changes; none when it is clean. */
export function changeBadge(counts: GitChangeCounts): vscode.ViewBadge | undefined {
  const value = counts.modified + counts.deleted;
  return value === 0
    ? undefined
    : { value, tooltip: vscode.l10n.t("{0} uncommitted change(s)", value) };
}
