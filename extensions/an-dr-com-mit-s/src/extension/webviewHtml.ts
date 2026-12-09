import { getNonce } from "@an-dr/commits-core-backend/utils/nonce";
import { GitGraphViewState } from "@an-dr/commits-core-protocol/types";
import { buildGraphShell, createLocalizedStrings } from "@an-dr/commits-webview-shell";
import * as vscode from "vscode";

import { Config } from "@/config";
import { EXTENSION_NAME } from "@/constant/const";
import { loadFileIcons } from "@/extension/fileIcons";
import { ExtensionState } from "@/extensionState";
import { buildExtensionUri } from "@/host/hostPaths";
import { RepoManager } from "@/repoManager";
import { buildSidebarShell } from "@/sidebar/sidebarShell";

/** The two pages the extension shows: the graph tab and the sidebar. */
export type GraphSurfaceKind = "graph" | "sidebar";

/**
 * Safely escape JSON for embedding in HTML script tags.
 * Prevents XSS by escaping characters that could break out of script context.
 */
function escapeJsonForHtml(obj: object): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/**
 * Exactly the configuration this module reads.
 *
 * Declared narrowly rather than taking the whole `Config` so a test can supply
 * a matching object with no type assertion. Reading a new setting here means
 * widening this type, which then fails any caller that has not supplied it —
 * the compile-time check a cast would have thrown away.
 */
export type WebviewHtmlConfig = Pick<
  Config,
  | "autoCenterCommitDetailsView"
  | "avatarMode"
  | "avatarShape"
  | "avatarSize"
  | "columnVisibility"
  | "committedVisual"
  | "dateFormat"
  | "timeFormat"
  | "fetchAvatars"
  | "graphColours"
  | "graphStyle"
  | "initialLoadCommits"
  | "loadMoreCommits"
  | "showCurrentBranchByDefault"
  | "refreshShortcutKey"
  | "uiDensity"
  | "branchPanelGroupsFirst"
  | "branchPanelFlattenSingleChildGroups"
  | "confirmAbortRepoInProgress"
>;

/** The extension state this module reads. */
export type WebviewHtmlState = Pick<
  ExtensionState,
  "getLastActiveRepo" | "isAvatarStorageAvailable"
>;

/** The repository lookup this module reads. */
export type WebviewHtmlRepos = Pick<RepoManager, "getRepos">;

export function buildWebviewHtml(opts: {
  webview: vscode.Webview;
  config: WebviewHtmlConfig;
  extensionPath: string;
  extensionState: WebviewHtmlState;
  repoManager: WebviewHtmlRepos;
  /** Which page to build: the full graph tab, or the source-control sidebar. */
  surface?: GraphSurfaceKind;
}): { html: string; isGraphLoaded: boolean } {
  const { webview, config, extensionPath, extensionState, repoManager } = opts;
  const surface = opts.surface ?? "graph";
  const nonce = getNonce();
  const l10nStrings = createLocalizedStrings(vscode.l10n.t);
  const viewState: GitGraphViewState = {
    autoCenterCommitDetailsView: config.autoCenterCommitDetailsView(),
    committedVisual: config.committedVisual(),
    avatarMode: config.avatarMode(),
    avatarSize: config.avatarSize(),
    avatarShape: config.avatarShape(),
    dateFormat: config.dateFormat(),
    timeFormat: config.timeFormat(),
    fetchAvatars: config.fetchAvatars() && extensionState.isAvatarStorageAvailable(),
    fileIcons: loadFileIcons(),
    uiDensity: config.uiDensity(),
    refreshShortcutKey: config.refreshShortcutKey(),
    branchPanelGroupsFirst: config.branchPanelGroupsFirst(),
    branchPanelFlattenSingleChildGroups: config.branchPanelFlattenSingleChildGroups(),
    confirmAbortRepoInProgress: config.confirmAbortRepoInProgress(),
    columnVisibility: config.columnVisibility(),
    graphColours: config.graphColours(),
    graphStyle: config.graphStyle(),
    initialLoadCommits: config.initialLoadCommits(),
    lastActiveRepo: extensionState.getLastActiveRepo(),
    loadMoreCommits: config.loadMoreCommits(),
    locale: vscode.env.language,
    repos: repoManager.getRepos(),
    showCurrentBranchByDefault: config.showCurrentBranchByDefault()
  };

  const numRepos = Object.keys(viewState.repos).length;
  let colorVars = "",
    colorParams = "";
  for (let i = 0; i < viewState.graphColours.length; i++) {
    colorVars += "--git-graph-color" + i + ":" + viewState.graphColours[i] + "; ";
    colorParams += '[data-color="' + i + '"]{--git-graph-color:var(--git-graph-color' + i + ");} ";
  }

  const compiledOutputUri = (file: string) =>
    webview.asWebviewUri(buildExtensionUri(extensionPath, "out", file));

  let body: string;
  if (numRepos > 0) {
    body = `<body style="${colorVars}">
		${surface === "sidebar" ? buildSidebarShell() : buildGraphShell(vscode.l10n.t)}
		<script nonce="${nonce}">var viewState = ${escapeJsonForHtml(viewState)};</script>
		<script nonce="${nonce}">var l10n = ${escapeJsonForHtml(l10nStrings)};</script>
		<script src="${compiledOutputUri(surface === "sidebar" ? "sidebar.js" : "web.min.js")}"></script>
		</body>`;
  } else {
    body = `<body class="unableToLoad" style="${colorVars}">
		<h2>${vscode.l10n.t("Unable to load Git Graph")}</h2>
		<p>${vscode.l10n.t("Either the current workspace does not contain a Git repository, or the Git repository is not configured correctly.")}</p>
		<p>${vscode.l10n.t('If you are using a portable Git installation, make sure you have set the Visual Studio Code Setting "git.path" to the path of your portable installation (e.g. "C:\\Program Files\\Git\\bin\\git.exe" on Windows).')}</p>
		</body>`;
  }

  const html = `<!DOCTYPE html>
	<html lang="en">
		<head>
			<meta charset="UTF-8">
			<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; font-src data:; script-src ${webview.cspSource} 'nonce-${nonce}'; img-src data:;">
			<meta name="viewport" content="width=device-width, initial-scale=1.0">
			<link rel="stylesheet" type="text/css" href="${compiledOutputUri("main.css")}">
			<link rel="stylesheet" type="text/css" href="${compiledOutputUri("dropdown.css")}">
			<link rel="stylesheet" type="text/css" href="${compiledOutputUri("tabler-icons.css")}">${
        surface === "sidebar"
          ? `\n			<link rel="stylesheet" type="text/css" href="${compiledOutputUri("sidebar.css")}">`
          : ""
      }
			<title>${EXTENSION_NAME}</title>
			<style>${colorParams}</style>
		</head>
		${body}
	</html>`;

  return { html, isGraphLoaded: numRepos > 0 };
}
