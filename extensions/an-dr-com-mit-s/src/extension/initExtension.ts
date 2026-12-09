import * as path from "path";

import { gitClientFactory } from "@an-dr/commits-core-backend/gitClient";
import { findGitRepos } from "@an-dr/commits-core-backend/queries/repoSearch";
import * as vscode from "vscode";

import { createAskpass } from "@/askpass/askpass";
import { promptForCredential } from "@/askpass/credentialPrompt";
import { AvatarManager } from "@/avatarManager";
import { EXTENSION_ID, getCommandId } from "@/constant/const";
import { DataSource } from "@/dataSource";
import { DiffDocProvider } from "@/diffDocProvider";
import { registerGraphViews } from "@/extension/graphViews";
import { createMaxDepthTracker } from "@/extension/maxDepthTracker";
import { registerPublicCommands } from "@/extension/publicCommands";
import {
  createCredentialGit,
  createRemoteCommands,
  runRemoteOperationWithGit
} from "@/extension/remoteOperations";
import { createRepositoryCommands } from "@/extension/repositoryCommands";
import { registerStatusBarCommands } from "@/extension/statusBarCommands";
import { ExtensionState } from "@/extensionState";
import { GitStatusMonitor } from "@/gitStatusMonitor";
import { logger } from "@/host/logger";
import { config, vscodeConfigPort } from "@/host/vscodeConfigPort";
import { vscodeWorkspacePort } from "@/host/vscodeHostPorts";
import { createVscodeStoragePort } from "@/host/vscodeStoragePort";
import { InlineBlameController } from "@/inlineBlame";
import { createRepoManager } from "@/repoManager";
import { StatusBarButtons } from "@/statusBarButtons";
import { StatusBarItem } from "@/statusBarItem";
import { showErrorMessage } from "@/utils";

export type InitExtension = typeof initExtension;

export function initExtension(
  ctx: vscode.ExtensionContext,
  repos: string[],
  statusBarItem: StatusBarItem
) {
  try {
    logger.log(`Initializing extension with ${repos.length} repo(s)`);

    const extensionState = new ExtensionState(createVscodeStoragePort(ctx));
    const avatarManager = new AvatarManager(config.gitPath, extensionState);

    ctx.subscriptions.push(
      vscode.commands.registerCommand(getCommandId("clearAvatarCache"), () => {
        avatarManager.clearCache();
      })
    );

    const gitClient = gitClientFactory(extensionState.getLastActiveRepo() ?? "", config.gitPath());
    const dataSource = new DataSource(gitClient, config.gitPath);
    ctx.subscriptions.push(
      vscode.workspace.registerTextDocumentContentProvider(
        DiffDocProvider.scheme,
        new DiffDocProvider(gitClient.getInstance)
      )
    );

    const maxDepth = createMaxDepthTracker(config.maxDepthOfRepoSearch());
    const repoManager = createRepoManager(extensionState, statusBarItem, config);
    repoManager.setRepos(repos);
    repoManager.sendRepos();
    void repoManager.checkReposExist();
    const gitStatusMonitor = new GitStatusMonitor(
      dataSource,
      extensionState,
      repoManager,
      statusBarItem,
      vscodeWorkspacePort
    );
    ctx.subscriptions.push(gitStatusMonitor);
    ctx.subscriptions.push(new InlineBlameController(dataSource, repoManager, config));
    // Git prompts for credentials through this endpoint; without it an
    // authenticated fetch, pull, or push would block on a terminal the
    // extension host does not have.
    let askpassEnv: Readonly<Record<string, string>> = {};
    void createAskpass(ctx.extensionPath, promptForCredential).then(
      (askpass) => {
        askpassEnv = askpass.env;
        ctx.subscriptions.push(askpass);
      },
      (error: unknown) => {
        logger.log(`Askpass unavailable: ${error instanceof Error ? error.message : error}`);
      }
    );

    // The toolbar and the palette share one set of handlers, so both paths
    // prompt for credentials and report failures identically.
    const remoteCommands = createRemoteCommands(
      gitStatusMonitor,
      () => askpassEnv,
      runRemoteOperationWithGit(config.gitPath)
    );
    ctx.subscriptions.push(
      ...registerStatusBarCommands(repoManager, gitStatusMonitor, dataSource, {
        pull: () => remoteCommands.runQuietly("pull"),
        push: () => remoteCommands.runQuietly("push")
      })
    );
    const statusBarButtons = new StatusBarButtons(config);
    statusBarButtons.setHasRepos(repos.length > 0);
    ctx.subscriptions.push(
      statusBarButtons,
      repoManager.onDidChangeRepos((current) =>
        statusBarButtons.setHasRepos(Object.keys(current).length > 0)
      ),
      vscodeConfigPort.onDidChange((e) => {
        if (e.affects(EXTENSION_ID, "statusBarButtons")) {
          statusBarButtons.refresh();
        }
      })
    );

    const credentialGit = createCredentialGit(config.gitPath);
    ctx.subscriptions.push(
      ...registerGraphViews(ctx, {
        config,
        extensionPath: ctx.extensionPath,
        extensionState,
        avatarManager,
        repoManager,
        gitStatusMonitor,
        runRemoteOperation: (operation) => remoteCommands.runQuietly(operation),
        credentialGit: (repo) => credentialGit(repo, askpassEnv)
      })
    );
    ctx.subscriptions.push(
      ...registerPublicCommands(
        ctx,
        {
          ...createRepositoryCommands(repoManager, gitStatusMonitor, config),
          fetch: remoteCommands.fetch,
          pull: remoteCommands.pull,
          push: remoteCommands.push
        },
        dataSource,
        new Set(["view", "clearAvatarCache"])
      )
    );

    const gitWatcher = vscode.workspace.createFileSystemWatcher("**/.git");
    ctx.subscriptions.push(
      gitWatcher,
      gitWatcher.onDidCreate((uri) => {
        const repoPath = path.dirname(uri.fsPath);
        if (repoManager.addRepo(repoPath)) {
          repoManager.sendRepos();
        }
      }),
      gitWatcher.onDidDelete((uri) => {
        const repoPath = path.dirname(uri.fsPath);
        if (repoManager.removeReposWithinFolder(repoPath)) {
          repoManager.sendRepos();
        }
      }),
      vscodeWorkspacePort.onDidChangeRootPaths(async (change) => {
        if (change.added.length > 0) {
          const repoDirs = await findGitRepos(
            [...change.added],
            config.gitPath(),
            config.maxDepthOfRepoSearch()
          );
          for (const repo of repoDirs) {
            repoManager.addRepo(repo);
          }
          if (repoDirs.length > 0) {
            repoManager.sendRepos();
          }
        }
        if (change.removed.length > 0) {
          let changes = false;
          for (const folder of change.removed) {
            if (repoManager.removeReposWithinFolder(folder)) {
              changes = true;
            }
          }
          if (changes) {
            repoManager.sendRepos();
          }
        }
      }),
      vscodeConfigPort.onDidChange((e) => {
        if (
          e.affects(EXTENSION_ID, "showStatusBarItem") ||
          e.affects(EXTENSION_ID, "statusBarItem.dirtyIndicator") ||
          config.affectsStatusBarIconOnly(e)
        ) {
          statusBarItem.refresh();
        } else if (e.affects("git", "path")) {
          gitClient.setGitPath(config.gitPath());
        } else if (e.affects(EXTENSION_ID, "maxDepthOfRepoSearch")) {
          if (maxDepth.increased(config.maxDepthOfRepoSearch())) {
            const paths = vscodeWorkspacePort.getRootPaths();
            void findGitRepos(paths, config.gitPath(), config.maxDepthOfRepoSearch()).then(
              (repoDirs) => {
                if (repoDirs.length > 0) {
                  repoManager.setRepos(repoDirs);
                  repoManager.sendRepos();
                }
              }
            );
          }
        }
      })
    );
  } catch (err) {
    logger.log(`Error during initialization: ${err instanceof Error ? err.message : String(err)}`);
    void showErrorMessage(vscode.l10n.t("Commits could not finish loading. Please retry."));
    throw err;
  }
}
