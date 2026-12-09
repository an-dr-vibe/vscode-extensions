import * as path from "node:path";

import * as vscode from "vscode";

import { DataSource } from "@/dataSource";
import { GitStatusMonitor } from "@/gitStatusMonitor";
import { RepoManager } from "@/repoManager";
import { STATUS_BAR_COMMANDS } from "@/statusBarItem";
import { showErrorMessage } from "@/utils";

type Pick = vscode.QuickPickItem & {
  target?: { kind: "local" | "remote" | "new"; name: string };
};

/**
 * Registers what the status bar items run, matching VS Code's Git items: a
 * repository picker, nested like the views' repository selector, and a branch
 * checkout picker that can also create a branch.
 */
export function registerStatusBarCommands(
  repoManager: RepoManager,
  statusMonitor: GitStatusMonitor,
  dataSource: DataSource
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(STATUS_BAR_COMMANDS.selectRepository, async () => {
      const active = statusMonitor.getStatus().repo;
      const selected = await vscode.window.showQuickPick(
        nestedRepoItems(repoManager.getRepos(), active),
        { placeHolder: vscode.l10n.t("Select a repository"), matchOnDetail: true }
      );
      if (selected !== undefined && selected.repo !== active) {
        // Every Commits view and the status bar follow this one selection.
        statusMonitor.selectRepo(selected.repo);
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
    })
  ];
}

/**
 * The repositories as the views' selector lists them: sorted by path, so a
 * submodule follows its parent, and indented one step per level of nesting.
 */
export function nestedRepoItems(
  repos: ReturnType<RepoManager["getRepos"]>,
  active: string | null = null
): Array<vscode.QuickPickItem & { repo: string }> {
  const paths = Object.keys(repos).toSorted();
  return paths.map((repo) => {
    const stated = (repos[repo] as { depth?: number }).depth;
    const depth =
      typeof stated === "number"
        ? stated
        : paths.filter((other) => other !== repo && repo.startsWith(other + "/")).length;
    // Quick pick labels drop ordinary leading spaces; no-break spaces stay.
    const indent = "\u00a0\u00a0\u00a0\u00a0".repeat(depth);
    return {
      label: `${indent}${depth > 0 ? "$(repo-forked)" : "$(repo)"} ${path.basename(repo)}`,
      description: repo === active ? vscode.l10n.t("active") : undefined,
      detail: `${indent}${repo}`,
      repo
    };
  });
}
