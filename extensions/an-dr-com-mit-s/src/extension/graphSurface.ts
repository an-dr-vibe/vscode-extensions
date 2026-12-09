import { gitClientFactory } from "@an-dr/commits-core-backend/gitClient";
import type { ResponseMessage } from "@an-dr/commits-core-protocol/types";
import type { SimpleGit } from "simple-git";
import * as vscode from "vscode";

import { AvatarManager } from "@/avatarManager";
import { Config } from "@/config";
import { DataSource } from "@/dataSource";
import { registerMessageHandlers } from "@/extension/messageHandler";
import { WebviewBridge, webviewBridgeFactory } from "@/extension/webviewBridge";
import { buildWebviewHtml, type GraphSurfaceKind } from "@/extension/webviewHtml";
import { ExtensionState } from "@/extensionState";
import { GitStatusMonitor } from "@/gitStatusMonitor";
import { vscodeConfigPort } from "@/host/vscodeConfigPort";
import { vscodeWatcherPort } from "@/host/vscodeHostPorts";
import { RepoFileWatcher } from "@/repoFileWatcher";
import { RepoManager } from "@/repoManager";

/**
 * What VS Code gives the graph to live in: an editor tab or a sidebar view.
 * Both carry a webview and report visibility and disposal, in different shapes,
 * so each caller adapts its own object to this one.
 */
export interface GraphHost {
  readonly webview: vscode.Webview;
  readonly visible: boolean;
  onDidChangeVisibility(listener: () => void): vscode.Disposable;
  onDidDispose(listener: () => void): vscode.Disposable;
}

/** The extension-wide services every graph surface shares. */
export interface GraphServices {
  config: Config;
  extensionPath: string;
  extensionState: ExtensionState;
  avatarManager: AvatarManager;
  repoManager: RepoManager;
  gitStatusMonitor: GitStatusMonitor;
  runRemoteOperation: (operation: "fetch" | "pull" | "push") => Promise<string | null>;
  credentialGit: (repo: string) => SimpleGit;
}

/** The webview options a graph host needs: scripts on, and only out/ readable. */
export function graphWebviewOptions(extensionPath: string): vscode.WebviewOptions {
  return {
    enableScripts: true,
    localResourceRoots: [vscode.Uri.file(`${extensionPath}/out`)]
  };
}

/**
 * Runs the Commits graph inside one host until the host is disposed.
 *
 * Each surface owns its Git client, file watcher, and message handlers, so the
 * editor tab and the sidebar view can show different repositories at once;
 * the repository list, avatars, and settings are shared.
 */
export function attachGraphSurface(
  host: GraphHost,
  services: GraphServices,
  kind: GraphSurfaceKind = "graph"
): vscode.Disposable {
  const { config, extensionPath, extensionState, avatarManager, repoManager } = services;
  const disposables: vscode.Disposable[] = [];

  const gitClient = gitClientFactory(extensionState.getLastActiveRepo() ?? "", config.gitPath());
  const dataSource = new DataSource(gitClient, config.gitPath);
  let isGraphLoaded = false;
  let wasVisible = host.visible;

  // The watcher and the bridge need each other, so the bridge is bound late.
  let bridge: WebviewBridge | undefined;
  const post = (msg: ResponseMessage) => void bridge?.post(msg);
  const repoFileWatcher = new RepoFileWatcher(vscodeWatcherPort, () => {
    if (host.visible) {
      post({ command: "refresh" });
    }
  });
  bridge = webviewBridgeFactory(host.webview, repoFileWatcher);
  disposables.push(avatarManager.registerBridge(post));

  const { onPanelShown } = registerMessageHandlers(bridge, {
    config,
    gitClient,
    dataSource,
    gitStatusMonitor: services.gitStatusMonitor,
    repoManager,
    extensionState,
    avatarManager,
    repoFileWatcher,
    runRemoteOperation: services.runRemoteOperation,
    credentialGit: services.credentialGit
  });

  function render() {
    const result = buildWebviewHtml({
      webview: host.webview,
      config,
      extensionPath,
      extensionState,
      repoManager,
      surface: kind
    });
    host.webview.html = result.html;
    isGraphLoaded = result.isGraphLoaded;
  }

  render();
  disposables.push(
    host.onDidChangeVisibility(() => {
      if (host.visible === wasVisible) {
        return;
      }
      wasVisible = host.visible;
      if (host.visible) {
        onPanelShown();
        render();
      } else {
        repoFileWatcher.stop();
      }
    }),
    repoManager.onDidChangeRepos((repos) => {
      if (!host.visible) {
        return;
      }
      const numRepos = Object.keys(repos).length;
      if ((numRepos === 0) === isGraphLoaded) {
        // The page switches between the graph and the "no repository" notice.
        render();
      } else {
        post({ command: "loadRepos", repos, lastActiveRepo: extensionState.getLastActiveRepo() });
      }
    }),
    vscodeConfigPort.onDidChange((event) => {
      if (event.affects("git", "path")) {
        gitClient.setGitPath(config.gitPath());
      }
    })
  );

  const surface = {
    dispose() {
      repoFileWatcher.stop();
      while (disposables.length > 0) {
        disposables.pop()!.dispose();
      }
    }
  };
  disposables.push(host.onDidDispose(() => surface.dispose()));
  return surface;
}
