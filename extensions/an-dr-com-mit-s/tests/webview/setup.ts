import * as path from "node:path";

import type * as GG from "@an-dr/commits-core-protocol/types";
import { setWebviewHost } from "@an-dr/commits-core-ui-widgets/utils/host";
import { createLocalizedStrings } from "@an-dr/commits-webview-shell";
import * as vscode from "vscode";

import { buildWebviewHtml, WebviewHtmlConfig } from "@/extension/webviewHtml";

/**
 * jsdom has no layout engine and so no ResizeObserver; the view observes panel
 * sizes to lay itself out, which a test without layout never needs to see.
 */
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

/**
 * Presents a view state as the configuration the HTML builder reads, so a test
 * declares its scenario once. Widening `WebviewHtmlConfig` breaks this
 * function, which is the intended signal that the new setting needs a value.
 */
function viewStateConfig(viewState: GG.GitGraphViewState): WebviewHtmlConfig {
  return {
    avatarMode: () => viewState.avatarMode,
    avatarShape: () => viewState.avatarShape,
    avatarSize: () => viewState.avatarSize,
    columnVisibility: () => viewState.columnVisibility,
    committedVisual: () => viewState.committedVisual,
    dateFormat: () => viewState.dateFormat,
    timeFormat: () => viewState.timeFormat,
    fetchAvatars: () => viewState.fetchAvatars,
    graphColours: () => viewState.graphColours,
    graphStyle: () => viewState.graphStyle,
    initialLoadCommits: () => viewState.initialLoadCommits,
    loadMoreCommits: () => viewState.loadMoreCommits,
    showCurrentBranchByDefault: () => viewState.showCurrentBranchByDefault,
    refreshShortcutKey: () => viewState.refreshShortcutKey,
    uiDensity: () => viewState.uiDensity,
    branchPanelGroupsFirst: () => viewState.branchPanelGroupsFirst,
    branchPanelFlattenSingleChildGroups: () => viewState.branchPanelFlattenSingleChildGroups,
    confirmAbortRepoInProgress: () => viewState.confirmAbortRepoInProgress
  };
}

export function createVscodeMock() {
  const sent: GG.RequestMessage[] = [];
  let state: WebViewState | null = null;

  const mock = {
    postMessage: (msg: GG.RequestMessage) => sent.push(msg),
    getState: () => state,
    setState: (s: WebViewState) => {
      state = s;
    }
  };

  global.acquireVsCodeApi = () => mock;
  // The core reaches its host through the injected transport, so installing
  // the mock means installing that too - not only the VS Code global.
  setWebviewHost({
    postMessage: mock.postMessage,
    getState: mock.getState,
    setState: mock.setState,
    getStyleValue: (name: string) => document.documentElement.style.getPropertyValue(name)
  });

  return {
    sentMessages: sent,
    clearMessages: () => sent.splice(0),
    getState: () => state
  };
}

/**
 * Builds the panel body with the real `buildWebviewHtml`, so the DOM a webview
 * test runs against is the DOM the extension actually ships. A hand-copied
 * duplicate would let markup the webview depends on drift out of the builder
 * without any test noticing.
 */
export function setupHtml(viewState: GG.GitGraphViewState) {
  // jsdom lays nothing out, so it has no scrolling; selecting a commit scrolls its row into view.
  Element.prototype.scrollIntoView ??= () => {};
  const { html } = buildWebviewHtml({
    webview: {
      asWebviewUri: (uri: { toString(): string }) => uri,
      cspSource: "vscode-webview:"
    } as never,
    config: viewStateConfig(viewState),
    extensionPath: path.resolve(__dirname, "../.."),
    extensionState: {
      getLastActiveRepo: () => viewState.lastActiveRepo,
      isAvatarStorageAvailable: () => true
    },
    repoManager: { getRepos: () => viewState.repos }
  });

  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(html);
  if (body === null) {
    throw new Error("buildWebviewHtml produced no body");
  }
  // The real scripts are loaded by the test itself via `import`, so strip the
  // tags rather than let jsdom try to fetch them.
  document.body.innerHTML = body[1].replace(/<script[\s\S]*?<\/script>/g, "");

  (global as unknown as { viewState: GG.GitGraphViewState }).viewState = viewState;
  global["l10n"] = createLocalizedStrings(vscode.l10n.t);
}

/**
 * Installs only the injected `l10n` global, for pure renderers that read it
 * without touching the DOM.
 */
export function setupL10n() {
  global["l10n"] = createLocalizedStrings(vscode.l10n.t);
}

export function receive(msg: GG.ResponseMessage) {
  window.dispatchEvent(new MessageEvent("message", { data: msg }));
}
