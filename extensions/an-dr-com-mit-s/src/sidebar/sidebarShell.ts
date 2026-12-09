import * as vscode from "vscode";

/**
 * The sidebar page's markup, top to bottom: the repository selector, the
 * checked-out branch with its remote buttons, the commit HEAD points at, the
 * working-tree changes, and the commit form pinned to the bottom. Branches and
 * the graph are left to the graph tab. It keeps the element ids the shared
 * widgets look up (repoSelect, repoInProgressBanner, dialog, contextMenu).
 */
export function buildSidebarShell(): string {
  const t = (text: string) => escape(vscode.l10n.t(text));
  return (
    `<div id="sbHeader">` +
    `<div id="sbRepoRow"><div id="repoSelect" class="dropdown"></div></div>` +
    `<div id="sbBranchRow"><span id="sbHeadBranch"></span><span id="sbHeadHash"></span>` +
    `<button id="sbPush" disabled data-title-pushed="${t("Everything is pushed")}"` +
    ` data-title-ahead="${t("Push {0} commit(s)")}"` +
    ` data-title-no-upstream="${t("Push — this branch has no upstream yet")}"></button></div>` +
    `<div id="sbHeadCommit" aria-label="${t("Current commit")}"></div>` +
    `</div>` +
    `<div id="repoInProgressBanner"></div>` +
    `<div id="sbChanges">` +
    `<div id="sbChangesHeader"><span>${t("Changes")}</span><span id="sbChangesCount"></span></div>` +
    `<div id="sbChangesList" class="filesPanelContent"></div>` +
    `</div>` +
    `<div id="sbCommitForm"></div>` +
    `<ul id="contextMenu"></ul><div id="dialogBacking"></div><div id="dialog"></div>`
  );
}

function escape(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
