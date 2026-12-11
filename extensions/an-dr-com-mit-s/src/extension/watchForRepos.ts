import { findGitRepos } from "@an-dr/commits-core-backend/queries/repoSearch";
import * as vscode from "vscode";

import { EXTENSION_NAME, getConfigKey, getVersionedStateKey } from "@/constant/const";
import type { InitExtension } from "@/extension/initExtension";
import { createMaxDepthTracker } from "@/extension/maxDepthTracker";
import { registerPublicCommands } from "@/extension/publicCommands";
import { selectGitRepository } from "@/extension/repositoryCommands";
import { config } from "@/host/vscodeConfigPort";
import { vscodeWorkspacePort } from "@/host/vscodeHostPorts";
import { StatusBarItem } from "@/statusBarItem";

type WatcherState = {
  disposed: boolean;
  disposables: vscode.Disposable[];
};

function dispose(state: WatcherState) {
  state.disposed = true;
  for (const d of state.disposables) {
    d.dispose();
  }
  state.disposables.length = 0;
}

async function check(
  ctx: vscode.ExtensionContext,
  state: WatcherState,
  onReposFound: InitExtension,
  statusBarItem: StatusBarItem
) {
  if (state.disposed) {
    return;
  }
  const paths = vscodeWorkspacePort.getRootPaths();
  const repoDirs = await findGitRepos(paths, config.gitPath(), config.maxDepthOfRepoSearch());
  if (repoDirs.length === 0 || state.disposed) {
    return;
  }
  dispose(state);
  onReposFound(ctx, repoDirs, statusBarItem);
}

export function watchForRepos(
  ctx: vscode.ExtensionContext,
  onReposFound: InitExtension,
  statusBarItem: StatusBarItem
): { dispose(): void } {
  const maxDepth = createMaxDepthTracker(config.maxDepthOfRepoSearch());
  const gitWatcher = vscode.workspace.createFileSystemWatcher("**/.git");
  const state: WatcherState = { disposed: false, disposables: [gitWatcher] };

  state.disposables.push(
    gitWatcher.onDidCreate(() => check(ctx, state, onReposFound, statusBarItem)),
    vscodeWorkspacePort.onDidChangeRootPaths(() => check(ctx, state, onReposFound, statusBarItem)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(getConfigKey("maxDepthOfRepoSearch"))) {
        if (maxDepth.increased(config.maxDepthOfRepoSearch())) {
          void check(ctx, state, onReposFound, statusBarItem);
        }
      }
    }),
    ...registerPublicCommands(ctx, {
      view: () => showMissingRepo(),
      openInTab: () => showMissingRepo(),
      clearAvatarCache: () => showMissingRepo(),
      addGitRepository: async () => {
        const repo = await selectGitRepository(config);
        if (repo === null || state.disposed) {
          return;
        }
        const key = getVersionedStateKey("externalRepos");
        const existing = ctx.workspaceState.get<string[]>(key, []);
        await ctx.workspaceState.update(key, [...new Set([...existing, repo])]);
        dispose(state);
        onReposFound(ctx, [repo], statusBarItem);
      }
    })
  );

  return { dispose: () => dispose(state) };
}

function showMissingRepo() {
  return vscode.window.showErrorMessage(EXTENSION_NAME, {
    detail: vscode.l10n.t(
      "Either the current workspace does not contain a Git repository, or the Git repository is not configured correctly."
    ),
    modal: true
  });
}
