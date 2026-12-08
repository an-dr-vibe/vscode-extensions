import * as vscode from "vscode";

import { EXTENSION_ID, EXTENSION_NAME, getCommandId } from "@/constant/const";
import { attachGraphSurface, GraphServices, graphWebviewOptions } from "@/extension/graphSurface";
import { buildExtensionUri } from "@/host/hostPaths";

/** Id of the Commits view in the Source Control sidebar, as package.json declares it. */
export const SIDEBAR_VIEW_ID = `${EXTENSION_ID}.sidebar`;

/**
 * Registers both places the graph can live: the editor tab opened by the View
 * command, and the view in the Source Control sidebar beside VS Code's own.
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

function tabIcon(extensionPath: string, services: GraphServices) {
  return services.config.tabIconColourTheme() === "colour"
    ? buildExtensionUri(extensionPath, "resources", "webview-icon.svg")
    : {
        light: buildExtensionUri(extensionPath, "resources", "webview-icon-light.svg"),
        dark: buildExtensionUri(extensionPath, "resources", "webview-icon-dark.svg")
      };
}
