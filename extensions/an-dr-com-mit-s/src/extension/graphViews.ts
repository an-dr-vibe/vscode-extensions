import type { GitChangeCounts } from "@an-dr/commits-core/data-source/models";
import * as vscode from "vscode";

import { EXTENSION_ID, EXTENSION_NAME, getCommandId } from "@/constant/const";
import { attachGraphSurface, GraphServices, graphWebviewOptions } from "@/extension/graphSurface";
import { buildExtensionUri } from "@/host/hostPaths";

/** Id of the Commits view in its own Activity Bar container, as package.json declares it. */
export const SIDEBAR_VIEW_ID = `${EXTENSION_ID}.sidebar`;

/**
 * Registers both places the graph can live: the editor tab opened by the View
 * command, and the view behind the Commits icon in the Activity Bar.
 */
export function registerGraphViews(ctx: vscode.ExtensionContext, services: GraphServices) {
  let tab: vscode.WebviewPanel | undefined;

  function openTab() {
    if (tab) {
      tab.reveal(vscode.window.activeTextEditor?.viewColumn);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      EXTENSION_ID,
      EXTENSION_NAME,
      vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One,
      graphWebviewOptions(ctx.extensionPath)
    );
    panel.iconPath = tabIcon(ctx.extensionPath, services);
    tab = panel;
    panel.onDidDispose(() => {
      tab = undefined;
    });
    attachGraphSurface(
      {
        webview: panel.webview,
        get visible() {
          return panel.visible;
        },
        onDidChangeVisibility: (listener) => panel.onDidChangeViewState(listener),
        onDidDispose: (listener) => panel.onDidDispose(listener)
      },
      services
    );
  }

  const sidebar: vscode.WebviewViewProvider = {
    resolveWebviewView(view) {
      view.webview.options = graphWebviewOptions(ctx.extensionPath);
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
        services
      );
    }
  };

  return [
    vscode.commands.registerCommand(getCommandId("view"), openTab),
    vscode.window.registerWebviewViewProvider(SIDEBAR_VIEW_ID, sidebar, {
      // The graph holds its scroll position, selection and open panels; a
      // hidden sidebar would otherwise rebuild them all on every return.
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

function tabIcon(extensionPath: string, services: GraphServices) {
  return services.config.tabIconColourTheme() === "colour"
    ? buildExtensionUri(extensionPath, "resources", "webview-icon.svg")
    : {
        light: buildExtensionUri(extensionPath, "resources", "webview-icon-light.svg"),
        dark: buildExtensionUri(extensionPath, "resources", "webview-icon-dark.svg")
      };
}
