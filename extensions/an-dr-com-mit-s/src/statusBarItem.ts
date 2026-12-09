import * as path from "node:path";

import type { GitChangeCounts } from "@an-dr/commits-core-protocol/models";
import * as vscode from "vscode";

import { Config } from "@/config";
import { EXTENSION_NAME, getCommandId } from "@/constant/const";
import type { RepoStatus } from "@/gitStatusMonitor";
import { logger } from "@/host/logger";

/** Commands behind the three items, registered by the extension once repositories exist. */
export const STATUS_BAR_COMMANDS = {
  selectRepository: getCommandId("statusBar.selectRepository"),
  checkout: getCommandId("statusBar.checkout")
} as const;

/**
 * The Commits status bar, laid out like VS Code's own Git items: the active
 * repository, then the checked-out branch (or the commit of a detached HEAD)
 * with the working-tree indicator. Clicking them switches the repository every
 * Commits view shows, or checks out a branch.
 */
export class StatusBarItem {
  private readonly repoItem: vscode.StatusBarItem;
  private readonly branchItem: vscode.StatusBarItem;
  private numRepos: number = 0;
  private status: RepoStatus = {
    repo: null,
    branchName: null,
    headHash: null,
    counts: { modified: 0, deleted: 0 },
    sync: null
  };
  private config: Config;

  constructor(context: vscode.ExtensionContext, config: Config) {
    this.config = config;
    // The highest priorities on the left put the items in the left corner,
    // ahead of the built-in ones; they descend so the order stays repo, branch.
    this.repoItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100001);
    this.branchItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100000);
    this.repoItem.name = `${EXTENSION_NAME}: ${vscode.l10n.t("Repository")}`;
    this.branchItem.name = `${EXTENSION_NAME}: ${vscode.l10n.t("Branch")}`;
    this.repoItem.command = STATUS_BAR_COMMANDS.selectRepository;
    this.branchItem.command = STATUS_BAR_COMMANDS.checkout;
    context.subscriptions.push(this.repoItem, this.branchItem);
    logger.log(
      `StatusBarItem created (showStatusBarItem=${config.showStatusBarItem()}, numRepos=0)`
    );
  }

  public setNumRepos(numRepos: number) {
    logger.log(`StatusBarItem.setNumRepos(${numRepos})`);
    this.numRepos = numRepos;
    this.refresh();
  }

  /** Updates the repository, HEAD and working-tree counts shown. */
  public setRepoStatus(status: RepoStatus) {
    this.status = status;
    this.refresh();
  }

  public refresh() {
    const show = this.config.showStatusBarItem();
    if (!show) {
      logger.log(`StatusBarItem.hide() (showStatusBarItem=${show}, numRepos=${this.numRepos})`);
      this.repoItem.hide();
      this.branchItem.hide();
      return;
    }
    logger.log(`StatusBarItem.show() (showStatusBarItem=${show}, numRepos=${this.numRepos})`);
    const iconOnly = this.config.statusBarIconOnly();
    if (this.numRepos === 0) {
      this.repoItem.hide();
      this.branchItem.text = iconOnly ? "$(eye)" : `$(eye) ${EXTENSION_NAME}`;
      this.branchItem.tooltip = vscode.l10n.t("No Git repository found — watching for one");
      this.branchItem.command = undefined;
      this.branchItem.show();
      return;
    }

    const { repo, branchName, headHash } = this.status;
    if (repo !== null) {
      const name = path.basename(repo);
      this.repoItem.text = iconOnly ? "$(repo)" : `$(repo) ${name}`;
      this.repoItem.tooltip = `${repo} — ${vscode.l10n.t("Select Repository")}`;
      this.repoItem.show();
    } else {
      this.repoItem.hide();
    }

    const dirty = this.formatDirty(this.status.counts);
    const detached = branchName === null && headHash !== null;
    const label = branchName ?? (headHash !== null ? headHash.substring(0, 8) : EXTENSION_NAME);
    const icon = detached ? "$(git-commit)" : "$(git-branch)";
    this.branchItem.text = iconOnly ? `${icon}${dirty}` : `${icon} ${label}${dirty}`;
    this.branchItem.tooltip = `${label} — ${vscode.l10n.t("Checkout Branch...")}`;
    this.branchItem.command = STATUS_BAR_COMMANDS.checkout;
    this.branchItem.show();
  }

  /**
   * Renders the working-tree indicator in the configured style: counted
   * (`+2 -1`), a single asterisk for any change at all, or nothing.
   */
  private formatDirty(changes: GitChangeCounts) {
    const style = this.config.statusBarDirtyIndicator();
    if (style === "none") {
      return "";
    }

    const isDirty = changes.modified > 0 || changes.deleted > 0;
    if (style === "*") {
      return isDirty ? " *" : "";
    }

    const parts: string[] = [];
    if (changes.modified > 0) {
      parts.push(`+${changes.modified}`);
    }
    if (changes.deleted > 0) {
      parts.push(`-${changes.deleted}`);
    }
    return parts.length === 0 ? "" : ` ${parts.join(" ")}`;
  }
}
