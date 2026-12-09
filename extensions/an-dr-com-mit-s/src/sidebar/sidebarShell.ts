import * as vscode from "vscode";

/**
 * The sidebar page's markup. It carries the element ids the shared widgets
 * look up (repoSelect, branchPanel and its sidebar, commitGraph, commitTable,
 * repoInProgressBanner, dialog, contextMenu), stacked as foldable sections
 * instead of the graph tab's columns.
 */
export function buildSidebarShell(): string {
  const t = (text: string) => escape(vscode.l10n.t(text));
  const section = (id: string, title: string, body: string, resizable: boolean) =>
    `<section id="${id}Section" class="sbSection${resizable ? " resizable" : ""}">` +
    `<div class="sbSectionHeader" tabindex="0" role="button" aria-expanded="true">` +
    `<span class="sbChevron"></span><span class="sbSectionTitle">${title}</span>` +
    `<span class="sbSectionCount"></span><span class="sbSectionActions"></span></div>` +
    `<div class="sbSectionBody">${body}</div>` +
    (resizable ? `<div class="sbGrip" title="${t("Drag to resize")}"></div>` : "") +
    `</section>`;
  return (
    `<div id="sbHeader">` +
    `<div id="sbRepoRow"><div id="repoSelect" class="dropdown"></div></div>` +
    `<div id="sbBranchRow"><span id="sbHeadBranch"></span><span id="sbHeadSync"></span>` +
    `<span class="sbSpacer"></span><span id="sbHeaderActions"></span></div>` +
    `</div>` +
    `<div id="repoInProgressBanner"></div>` +
    section(
      "branches",
      t("Branches"),
      `<aside id="branchPanelSidebar"><div id="branchPanel"></div>` +
        `<div id="branchPanelResizeHandle"></div></aside><div id="sidebarToggleBtn"></div>`,
      true
    ) +
    section(
      "graph",
      t("Graph"),
      `<div id="graphScroll"><div id="content"><div id="commitGraph"></div>` +
        `<div id="commitTable"></div></div></div>`,
      true
    ) +
    section(
      "changes",
      t("Changes"),
      `<div id="sbChangesFooter"></div><div id="sbChangesList" class="filesPanelContent"></div>`,
      false
    ) +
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
