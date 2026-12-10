import {
  checkoutBranch,
  createBranch,
  deleteBranch,
  renameBranch
} from "@an-dr/commits-core-backend/actions/branch";
import {
  checkoutCommit,
  cherrypickCommit,
  rebase,
  resetToCommit,
  revertCommit
} from "@an-dr/commits-core-backend/actions/commit";
import { runInProgressOperation } from "@an-dr/commits-core-backend/actions/inProgress";
import { mergeBranch, mergeCommit } from "@an-dr/commits-core-backend/actions/merge";
import {
  addRemote,
  deleteRemoteBranch,
  pullBranch,
  pushBranch,
  removeRemote,
  renameRemote,
  setDefaultRemote,
  setRemoteUrl
} from "@an-dr/commits-core-backend/actions/remote";
import { updateSubmodules } from "@an-dr/commits-core-backend/actions/submodule";
import { addTag, deleteTag, pushTag } from "@an-dr/commits-core-backend/actions/tag";
import {
  commitChanges,
  discardFiles,
  setAuthorIdentity,
  stageFiles,
  unstageFiles
} from "@an-dr/commits-core-backend/actions/workingTree";
import { GitClient } from "@an-dr/commits-core-backend/gitClient";
import { authorIdentity } from "@an-dr/commits-core-backend/queries/authorIdentity";
import { commitComparison } from "@an-dr/commits-core-backend/queries/commitComparison";
import { commitDetails } from "@an-dr/commits-core-backend/queries/commitDetails";
import { fullDiffContent } from "@an-dr/commits-core-backend/queries/fullDiffContent";
import { submoduleStatus } from "@an-dr/commits-core-backend/queries/submoduleStatus";
import { workingTreeChanges } from "@an-dr/commits-core-backend/queries/workingTreeChanges";
import { abbrevCommit } from "@an-dr/commits-core-backend/utils/string";
import type { RepoInProgressType } from "@an-dr/commits-core-protocol/git";
import { GitFileChangeType } from "@an-dr/commits-core-protocol/git";
import { RequestMessage, ResponseMessage } from "@an-dr/commits-core-protocol/types";
import type { SimpleGit } from "simple-git";
import * as vscode from "vscode";

import { AvatarManager } from "@/avatarManager";
import { Config } from "@/config";
import { DataSource } from "@/dataSource";
import { encodeDiffDocUri } from "@/diffDocProvider";
import { WebviewBridge } from "@/extension/webviewBridge";
import { ExtensionState } from "@/extensionState";
import { GitStatusMonitor } from "@/gitStatusMonitor";
import { copyToClipboard } from "@/host/clipboard";
import { logger } from "@/host/logger";
import { RepoFileWatcher } from "@/repoFileWatcher";
import { RepoManager } from "@/repoManager";
import {
  archive,
  getRelativeTimeDiff,
  openExtensionSettings,
  openExternalUrl,
  openFile,
  viewFileAtRevision,
  viewScm,
  viewSubmoduleDiff
} from "@/utils";

function viewDiff(
  repo: string,
  commitHash: string,
  oldFilePath: string,
  newFilePath: string,
  type: GitFileChangeType
): Promise<boolean> {
  const abbrevHash = abbrevCommit(commitHash);
  const pathComponents = newFilePath.split("/");
  const title =
    pathComponents[pathComponents.length - 1] +
    " (" +
    (type === "A"
      ? vscode.l10n.t("Added in {0}", abbrevHash)
      : type === "D"
        ? vscode.l10n.t("Deleted in {0}", abbrevHash)
        : abbrevCommit(commitHash) + "^ ↔ " + abbrevCommit(commitHash)) +
    ")";
  return new Promise<boolean>((resolve) => {
    vscode.commands
      .executeCommand(
        "vscode.diff",
        encodeDiffDocUri(repo, oldFilePath, commitHash + "^"),
        encodeDiffDocUri(repo, newFilePath, commitHash),
        title,
        { preview: true }
      )
      .then(() => resolve(true))
      .then(() => resolve(false));
  });
}

export function registerMessageHandlers(
  bridge: WebviewBridge,
  deps: {
    config: Config;
    gitClient: GitClient;
    dataSource: DataSource;
    gitStatusMonitor: GitStatusMonitor;
    repoManager: RepoManager;
    extensionState: ExtensionState;
    avatarManager: AvatarManager;
    repoFileWatcher: RepoFileWatcher;
    /**
     * Runs a remote operation, supplied by the caller that owns askpass, and
     * answers with Git's failure text or null.
     */
    runRemoteOperation: (operation: "fetch" | "pull" | "push") => Promise<string | null>;
    /**
     * A Git instance for a repository that can prompt for credentials, for
     * every action that talks to a remote.
     */
    credentialGit: (repo: string) => SimpleGit;
    /** Test seam for the non-interactive Git operation runner. */
    runInProgressOperation?: (
      repo: string,
      type: RepoInProgressType,
      action: "continue" | "abort"
    ) => Promise<void>;
  }
) {
  const {
    config,
    gitClient,
    dataSource,
    gitStatusMonitor,
    repoManager,
    extensionState,
    avatarManager,
    repoFileWatcher
  } = deps;

  let currentRepo: string | null = null;

  function registerAction<T extends RequestMessage["command"]>(
    command: T,
    handler: (msg: Extract<RequestMessage, { command: T }>) => Promise<void>
  ) {
    bridge.onMessage(command, async (msg) => {
      let status: string | null = null;
      try {
        await handler(msg);
      } catch (e: unknown) {
        status = e instanceof Error ? e.message : String(e);
      }
      bridge.post({ command, status } as ResponseMessage);
    });
  }

  // --- Action handlers ---

  registerAction("addTag", (msg) => addTag(gitClient.getInstance(), msg));
  registerAction("deleteTag", (msg) => deleteTag(gitClient.getInstance(), msg));
  registerAction("createBranch", (msg) => createBranch(gitClient.getInstance(), msg));
  registerAction("deleteBranch", (msg) => deleteBranch(gitClient.getInstance(), msg));
  registerAction("renameBranch", (msg) => renameBranch(gitClient.getInstance(), msg));
  registerAction("checkoutBranch", (msg) => checkoutBranch(gitClient.getInstance(), msg));
  registerAction("checkoutCommit", (msg) => checkoutCommit(gitClient.getInstance(), msg));
  registerAction("cherrypickCommit", (msg) => cherrypickCommit(gitClient.getInstance(), msg));
  registerAction("revertCommit", (msg) => revertCommit(gitClient.getInstance(), msg));
  registerAction("resetToCommit", (msg) => resetToCommit(gitClient.getInstance(), msg));
  registerAction("mergeBranch", (msg) => mergeBranch(gitClient.getInstance(), msg));
  registerAction("mergeCommit", (msg) => mergeCommit(gitClient.getInstance(), msg));
  registerAction("rebase", (msg) => rebase(gitClient.getInstance(), msg));
  registerAction("stageFiles", (msg) => stageFiles(gitClient.getInstance(), msg));
  registerAction("unstageFiles", (msg) => unstageFiles(gitClient.getInstance(), msg));
  registerAction("discardFiles", (msg) => discardFiles(gitClient.getInstance(), msg));
  registerAction("commitChanges", (msg) => commitChanges(gitClient.getInstance(), msg));
  registerAction("setAuthorIdentity", (msg) => setAuthorIdentity(gitClient.getInstance(), msg));
  registerAction("addRemote", (msg) => addRemote(gitClient.getInstance(), msg));
  registerAction("renameRemote", (msg) => renameRemote(gitClient.getInstance(), msg));
  registerAction("removeRemote", (msg) => removeRemote(gitClient.getInstance(), msg));
  registerAction("setRemoteUrl", (msg) => setRemoteUrl(gitClient.getInstance(), msg));
  registerAction("setDefaultRemote", (msg) => setDefaultRemote(gitClient.getInstance(), msg));

  /** The selected repository's credential-carrying Git, or a failure the view shows. */
  function remoteGit(): SimpleGit {
    if (currentRepo === null) {
      throw new Error(vscode.l10n.t("No repository is selected."));
    }
    return deps.credentialGit(currentRepo);
  }
  registerAction("pushTag", (msg) => pushTag(remoteGit(), msg));
  registerAction("pushBranch", (msg) => pushBranch(remoteGit(), msg));
  registerAction("pullBranch", (msg) => pullBranch(remoteGit(), msg.remote, msg.branchName));
  registerAction("deleteRemoteBranch", (msg) =>
    deleteRemoteBranch(remoteGit(), msg.remote, msg.branchName)
  );
  registerAction("submoduleUpdate", () => updateSubmodules(remoteGit()));
  // Tools are a desktop setting: this host configures none, so the view never
  // offers one, and a stray request gets a plain answer rather than silence.
  registerAction("runTool", async () => {
    throw new Error(vscode.l10n.t("External tools are not available in VS Code."));
  });
  registerAction("inProgressAction", async (msg) => {
    if (msg.action !== "continue" && msg.action !== "abort") {
      throw new Error(vscode.l10n.t("Unsupported repository operation action."));
    }
    if (currentRepo === null) {
      throw new Error(vscode.l10n.t("No repository is selected."));
    }
    const state = await dataSource.getRepoInProgress(currentRepo);
    if (state === null || state.type !== msg.operationType) {
      throw new Error(
        vscode.l10n.t("The repository operation has changed. Refresh and try again.")
      );
    }
    if (deps.runInProgressOperation) {
      await deps.runInProgressOperation(currentRepo, msg.operationType, msg.action);
    } else {
      await runInProgressOperation(config.gitPath(), currentRepo, msg.operationType, msg.action);
    }
  });

  // --- Query handlers ---

  bridge.onMessage("authorIdentity", async () => {
    bridge.post({ command: "authorIdentity", ...(await authorIdentity(gitClient.getInstance())) });
  });
  bridge.onMessage("workingTreeChanges", async () => {
    bridge.post({
      command: "workingTreeChanges",
      ...(await workingTreeChanges(gitClient.getInstance()))
    });
  });

  bridge.onMessage("submoduleStatus", async () => {
    if (currentRepo === null) {
      return;
    }
    bridge.post({
      command: "submoduleStatus",
      repo: currentRepo,
      submodules: await submoduleStatus(gitClient.getInstance())
    });
  });

  bridge.onMessage("loadCommits", async (msg) => {
    bridge.post({
      command: "loadCommits",
      ...(await dataSource.loadCommits({
        branchName: msg.branchName,
        branches: msg.branches,
        maxCommits: msg.maxCommits,
        showRemoteBranches: msg.showRemoteBranches,
        hard: msg.hard,
        dateType: config.dateType(),
        showUncommittedChanges: config.showUncommittedChanges()
      }))
    });
  });

  bridge.onMessage("loadBranches", async (msg) => {
    bridge.post({
      command: "loadBranches",
      ...(await dataSource.loadBranches({
        showRemoteBranches: msg.showRemoteBranches,
        hard: msg.hard,
        currentRepo: currentRepo!,
        gitPath: config.gitPath()
      }))
    });
  });

  bridge.onMessage("repoInProgress", async () => {
    bridge.post({
      command: "repoInProgress",
      state: currentRepo === null ? null : await dataSource.getRepoInProgress(currentRepo)
    });
  });

  bridge.onMessage("commitDetails", async (msg) => {
    bridge.post({
      command: "commitDetails",
      ...(await commitDetails(gitClient.getInstance(), {
        commitHash: msg.commitHash,
        dateType: config.dateType()
      }))
    });
  });

  bridge.onMessage("commitComparison", async (msg) => {
    bridge.post({
      command: "commitComparison",
      ...(await commitComparison(gitClient.getInstance(), {
        fromHash: msg.fromHash,
        toHash: msg.toHash
      }))
    });
  });

  bridge.onMessage("fullDiffContent", async (msg) => {
    bridge.post({
      command: "fullDiffContent",
      ...(await fullDiffContent(gitClient.getInstance(), {
        repo: msg.repo,
        fromHash: msg.fromHash,
        toHash: msg.toHash,
        oldFilePath: msg.oldFilePath,
        newFilePath: msg.newFilePath,
        type: msg.type,
        staged: msg.staged
      }))
    });
  });

  // --- Infrastructure handlers ---

  bridge.onMessage("selectRepo", (msg) => {
    if (msg.repo === currentRepo) {
      return;
    }
    currentRepo = msg.repo;
    gitClient.setRepo(msg.repo);
    gitStatusMonitor.selectRepo(msg.repo);
    repoFileWatcher.start(msg.repo);
  });

  // The toolbar buttons reuse the same handlers as the palette commands, so
  // credentials, error reporting, and status refresh behave identically.
  bridge.onMessage("remoteOperation", async (msg) => {
    // The operation names a handler to invoke, so it is checked against the
    // known set rather than trusted; the type is erased over the message port.
    if (msg.operation !== "fetch" && msg.operation !== "pull" && msg.operation !== "push") {
      logger.log(`Ignoring unknown remote operation: ${String(msg.operation)}`);
      return;
    }
    bridge.post({
      command: "remoteOperation",
      operation: msg.operation,
      status: await deps.runRemoteOperation(msg.operation)
    });
  });

  bridge.onMessage("loadRepos", async (msg) => {
    if (!msg.check || !(await repoManager.checkReposExist())) {
      bridge.post({
        command: "loadRepos",
        repos: repoManager.getRepos(),
        lastActiveRepo: extensionState.getLastActiveRepo()
      });
    }
  });

  bridge.onMessage("fetchAvatar", (msg) => {
    avatarManager.fetchAvatarImage(msg.email, msg.repo, msg.commits);
  });

  bridge.onMessage("saveRepoState", (msg) => {
    repoManager.setRepoState(msg.repo, msg.state);
  });

  bridge.onMessage("copyToClipboard", async (msg) => {
    bridge.post({
      command: "copyToClipboard",
      type: msg.type,
      success: await copyToClipboard(msg.data)
    });
  });

  bridge.onMessage("viewDiff", async (msg) => {
    bridge.post({
      command: "viewDiff",
      success: await viewDiff(msg.repo, msg.commitHash, msg.oldFilePath, msg.newFilePath, msg.type)
    });
  });

  function registerUtilityAction<
    T extends Exclude<RequestMessage["command"], "getRelativeTimeDiff">
  >(command: T, handler: (msg: Extract<RequestMessage, { command: T }>) => Promise<string | null>) {
    bridge.onMessage(command, async (msg) => {
      bridge.post({ command, error: await handler(msg) } as ResponseMessage);
    });
  }

  registerUtilityAction("archive", (msg) => archive(msg.repo, msg.ref, dataSource));
  registerUtilityAction("viewSubmoduleDiff", (msg) =>
    viewSubmoduleDiff(msg.repo, msg.fromHash, msg.toHash, msg.filePath, dataSource)
  );
  registerUtilityAction("viewScm", () => viewScm());
  registerUtilityAction("viewFileAtRevision", (msg) =>
    viewFileAtRevision(msg.repo, msg.hash, msg.filePath)
  );
  registerUtilityAction("openFile", (msg) =>
    openFile(msg.repo, msg.filePath, msg.hash, dataSource)
  );
  registerUtilityAction("openExternalUrl", (msg) => openExternalUrl(msg.url, msg.type));
  registerUtilityAction("openExtensionSettings", () => openExtensionSettings());
  bridge.onMessage("getRelativeTimeDiff", (msg) => {
    bridge.post({
      command: "getRelativeTimeDiff",
      value: getRelativeTimeDiff(msg.unixTimestamp)
    });
  });

  return {
    onPanelShown: () => {
      currentRepo = null;
    }
  };
}
