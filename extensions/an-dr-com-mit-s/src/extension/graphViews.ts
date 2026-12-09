import * as vscode from "vscode";

import { EXTENSION_ID, EXTENSION_NAME, getCommandId } from "@/constant/const";
import { attachGraphSurface, GraphServices, graphWebviewOptions } from "@/extension/graphSurface";
import { buildExtensionUri } from "@/host/hostPaths";
import { registerSidebar } from "@/sidebar/sidebarView";

/**
 * Registers the graph's editor tab, opened by the View command, and the
 * source-control sidebar behind the Commits icon in the Activity Bar.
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

  return [
    vscode.commands.registerCommand(getCommandId("view"), openTab),
    ...registerSidebar(services)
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
