import * as path from "node:path";

import * as vscode from "vscode";

import { DataSource } from "@/dataSource";
import { GitStatusMonitor } from "@/gitStatusMonitor";
import { RepoManager } from "@/repoManager";
import { STATUS_BAR_COMMANDS } from "@/statusBarItem";
import { getSortedRepositoryPaths, showErrorMessage } from "@/utils";

type Pick = vscode.QuickPickItem & {
  target?: { kind: "local" | "remote" | "new"; name: string };
};

/**
 * Registers what the status bar items run, matching VS Code's Git items: a
 * repository picker, a branch checkout picker that can also create a branch,
 * and a sync that pulls and then pushes.
 */
export function registerStatusBarCommands(
  repoManager: RepoManager,
  statusMonitor: GitStatusMonitor,
  dataSource: DataSource,
  remote: { pull: () => Promise<string | null>; push: () => Promise<string | null> }
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(STATUS_BAR_COMMANDS.selectRepository, async () => {
      const active = statusMonitor.getStatus().repo;
      const selected = await vscode.window.showQuickPick(
        getSortedRepositoryPaths(repoManager.getRepos()).map((repo) => ({
          label: path.basename(repo),
          description: repo === active ? vscode.l10n.t("active") : undefined,
          detail: repo,
          repo
        })),
        { placeHolder: vscode.l10n.t("Select a repository") }
      );
      if (selected !== undefined && selected.repo !== active) {
        statusMonitor.selectRepo(selected.repo);
        // The views follow the last active repository they are sent.
        repoManager.sendRepos();
      }
    }),

    vscode.commands.registerCommand(STATUS_BAR_COMMANDS.checkout, async () => {
      const { repo, branchName } = statusMonitor.getStatus();
      if (repo === null) {
        return;
      }
      const branches = await dataSource.listBranches(repo);
      if (branches === null) {
        await showErrorMessage(vscode.l10n.t("Unable to list the branches of {0}.", repo));
        return;
      }
      const create: Pick = {
        label: `$(plus) ${vscode.l10n.t("Create new branch...")}`,
        alwaysShow: true
      };
      const items: Pick[] = [
        create,
        { label: vscode.l10n.t("Branches"), kind: vscode.QuickPickItemKind.Separator },
        ...branches.local.map((name) => ({
          label: `$(git-branch) ${name}`,
          description: name === branchName ? vscode.l10n.t("current") : undefined,
          target: { kind: "local" as const, name }
        })),
        { label: vscode.l10n.t("Remote branches"), kind: vscode.QuickPickItemKind.Separator },
        ...branches.remote.map((name) => ({
          label: `$(cloud) ${name}`,
          target: { kind: "remote" as const, name }
        }))
      ];
      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: vscode.l10n.t("Select a branch to checkout")
      });
      if (picked === undefined) {
        return;
      }
      let target = picked.target;
      if (picked === create) {
        const name = await vscode.window.showInputBox({
          prompt: vscode.l10n.t("New branch name"),
          validateInput: (value) =>
            value.trim() === "" || /\s/.test(value.trim())
              ? vscode.l10n.t("Enter a branch name without spaces")
              : null
        });
        if (name === undefined) {
          return;
        }
        target = { kind: "new", name: name.trim() };
      }
      if (target === undefined || (target.kind === "local" && target.name === branchName)) {
        return;
      }
      const error = await dataSource.checkout(repo, target);
      statusMonitor.refreshStatus();
      if (error !== null) {
        await showErrorMessage(vscode.l10n.t("Unable to checkout: {0}", error));
      }
    }),

    vscode.commands.registerCommand(STATUS_BAR_COMMANDS.sync, async () => {
      const error = (await remote.pull()) ?? (await remote.push());
      if (error !== null) {
        await showErrorMessage(vscode.l10n.t("Synchronize failed: {0}", error));
      }
    })
  ];
}
