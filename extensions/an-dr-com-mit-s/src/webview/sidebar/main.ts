import type { GitCommitNode } from "@an-dr/commits-core-protocol/git";
import type { GitWorkingTreeChange } from "@an-dr/commits-core-protocol/models";
import type { GitRepoSet, ResponseMessage } from "@an-dr/commits-core-protocol/types";
import {
  BranchPanel,
  NO_REMOTE_INFO,
  TAG_PREFIX
} from "@an-dr/commits-core-ui-widgets/branchPanel";
import {
  renderChangesFooter,
  renderChangesPanel
} from "@an-dr/commits-core-ui-widgets/changesPanelRender";
import { renderCommitRows } from "@an-dr/commits-core-ui-widgets/commitRows";
import {
  showConfirmationDialog,
  showErrorDialog,
  showRefInputDialog
} from "@an-dr/commits-core-ui-widgets/dialog";
import { Dropdown } from "@an-dr/commits-core-ui-widgets/dropdown";
import { Graph } from "@an-dr/commits-core-ui-widgets/graph";
import { RepoInProgressBanner } from "@an-dr/commits-core-ui-widgets/repoInProgressBanner";
import { repoDropdownOptions } from "@an-dr/commits-core-ui-widgets/repoOptions";
import { abbrevCommit } from "@an-dr/commits-core-ui-widgets/utils/git";
import { sendMessage, setWebviewHost } from "@an-dr/commits-core-ui-widgets/utils/host";
import { escapeHtml } from "@an-dr/commits-core-ui-widgets/utils/html";
import { svgIcons } from "@an-dr/commits-core-ui-widgets/utils/icons";

/**
 * The Commits sidebar: the graph tab's widgets stacked for a narrow column.
 *
 * The repository selector, branch panel, commit rows, graph lanes, changes
 * list, commit footer and dialogs are the same widgets the tab uses, fed by
 * the same host messages. This module only lays them out and decides what the
 * sidebar shows: the checked-out branch's history and the working tree.
 */

/** View state of this page, kept across reloads through the webview state. */
interface SidebarState {
  folded: Record<string, boolean>;
  heights: Record<string, number>;
  message: string;
  amend: boolean;
}

const api = acquireVsCodeApi();
const saved = api.getState() as unknown as Partial<SidebarState> | null;
const state: SidebarState = { folded: {}, heights: {}, message: "", amend: false, ...saved };
const save = () => api.setState(state as unknown as WebViewState);

setWebviewHost({
  postMessage: (message) => api.postMessage(message),
  getState: () => api.getState(),
  setState: (s) => api.setState(s),
  getStyleValue: (name) => document.documentElement.style.getPropertyValue(name)
});

/** How many commits of the checked-out branch the graph loads. */
const GRAPH_COMMITS = 200;

const config: Config = {
  autoCenterCommitDetailsView: viewState.autoCenterCommitDetailsView,
  committedVisual: viewState.committedVisual,
  avatarMode: viewState.avatarMode,
  avatarSize: viewState.avatarSize,
  avatarShape: viewState.avatarShape,
  fetchAvatars: false,
  graphColours: viewState.graphColours,
  graphStyle: viewState.graphStyle,
  initialLoadCommits: GRAPH_COMMITS,
  loadMoreCommits: GRAPH_COMMITS,
  showCurrentBranchByDefault: true,
  grid: { x: 16, y: 24, offsetX: 8, offsetY: 12, expandY: 250 }
};

let repos: GitRepoSet = viewState.repos;
let currentRepo: string | null = null;
let branchHead: string | null = null;
let commitHead: string | null = null;
let commits: GitCommitNode[] = [];
let changes: GitWorkingTreeChange[] = [];
const closedFolders = new Set<string>();

const el = (id: string) => document.getElementById(id)!;

// ---------- widgets ----------

const repoDropdown = new Dropdown("repoSelect", true, l10n.repo, (repo) => {
  if (repos[repo]?.submodule === "uninitialized") {
    // Git in an empty submodule folder walks up to its parent, which would
    // show the wrong history; keep the selection until it is initialized.
    repoDropdown.setSelected(currentRepo ?? "");
    showErrorDialog(l10n.submodulesUninitialized, repo, null);
    return;
  }
  selectRepo(repo);
});

const branchPanel = new BranchPanel(
  { hidden: false },
  () => {},
  () => {},
  (value, kind, source) => {
    if (kind === "doubleClick") {
      checkout(value, source);
    }
  },
  () => {}
);

const graph = new Graph("commitGraph", config);

const inProgressBanner = new RepoInProgressBanner((type, action) => {
  const run = () => sendMessage({ command: "inProgressAction", operationType: type, action });
  if (action === "abort" && viewState.confirmAbortRepoInProgress) {
    showConfirmationDialog(l10n.repoInProgressAbortConfirm.replace("{0}", type), run, null);
  } else {
    run();
  }
});

// ---------- header ----------

function headerButton(icon: string, title: string, onClick: () => void) {
  const button = document.createElement("div");
  button.className = "iconBtn";
  button.title = title;
  button.innerHTML = icon;
  button.addEventListener("click", onClick);
  return button;
}

// The same glyphs and titles as the graph tab's toolbar.
el("sbHeaderActions").append(
  headerButton('<i class="ti ti-download"></i>', l10n.fetchFromRemotes, () =>
    sendMessage({ command: "remoteOperation", operation: "fetch" })
  ),
  headerButton('<i class="ti ti-arrow-down"></i>', l10n.pullCurrentBranch, () =>
    sendMessage({ command: "remoteOperation", operation: "pull" })
  ),
  headerButton('<i class="ti ti-arrow-up"></i>', l10n.pushCurrentBranch, () =>
    sendMessage({ command: "remoteOperation", operation: "push" })
  ),
  headerButton('<i class="ti ti-refresh"></i>', l10n.refresh, () => refresh())
);

function renderHeader() {
  const remote = branchHead === null ? undefined : findUpstream(branchHead);
  el("sbHeadBranch").innerHTML =
    svgIcons.currentBranch +
    "<b>" +
    escapeHtml(branchHead ?? (commitHead !== null ? abbrevCommit(commitHead) : "")) +
    "</b>";
  el("sbHeadSync").textContent = remote ?? "";
}

let upstreams: Readonly<Record<string, string>> = {};
function findUpstream(branch: string) {
  return upstreams[branch] === undefined ? undefined : `→ ${upstreams[branch]}`;
}

// ---------- sections ----------

for (const section of Array.from(document.querySelectorAll<HTMLElement>(".sbSection"))) {
  const id = section.id;
  const header = section.querySelector(".sbSectionHeader") as HTMLElement;
  const body = section.querySelector(".sbSectionBody") as HTMLElement;
  const applyFold = () => {
    const folded = state.folded[id] === true;
    section.classList.toggle("folded", folded);
    header.setAttribute("aria-expanded", String(!folded));
  };
  const toggle = () => {
    state.folded[id] = !(state.folded[id] === true);
    save();
    applyFold();
  };
  header.addEventListener("click", (e: MouseEvent) => {
    if (!(e.target as Element).closest(".sbSectionActions")) {
      toggle();
    }
  });
  header.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  });
  applyFold();
  if (state.heights[id]) {
    body.style.height = `${state.heights[id]}px`;
  }
  section.querySelector(".sbGrip")?.addEventListener("pointerdown", (event: Event) => {
    const e = event as PointerEvent;
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = body.getBoundingClientRect().height;
    const move = (ev: PointerEvent) => {
      state.heights[id] = Math.max(60, startHeight + ev.clientY - startY);
      body.style.height = `${state.heights[id]}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      save();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}

function setCount(section: string, count: number | null) {
  el(`${section}Section`).querySelector(".sbSectionCount")!.textContent =
    count === null || count === 0 ? "" : String(count);
}

// ---------- loading ----------

function loadRepos(next: GitRepoSet, lastActiveRepo: string | null) {
  repos = next;
  const paths = Object.keys(repos);
  repoDropdown.setOptions(repoDropdownOptions(repos), currentRepo ?? "");
  if (paths.length === 0) {
    return;
  }
  if (currentRepo === null || repos[currentRepo] === undefined) {
    selectRepo(lastActiveRepo !== null && repos[lastActiveRepo] ? lastActiveRepo : paths[0]);
  } else if (lastActiveRepo !== null && lastActiveRepo !== currentRepo && repos[lastActiveRepo]) {
    selectRepo(lastActiveRepo);
  }
}

function selectRepo(repo: string) {
  currentRepo = repo;
  repoDropdown.setSelected(repo);
  sendMessage({ command: "selectRepo", repo });
  refresh();
}

function refresh() {
  if (currentRepo === null) {
    return;
  }
  sendMessage({ command: "loadBranches", showRemoteBranches: true, hard: true });
  sendMessage({ command: "workingTreeChanges", repo: currentRepo });
  sendMessage({ command: "repoInProgress" });
}

function loadBranches(
  branches: string[],
  head: string | null,
  remoteInfo: typeof NO_REMOTE_INFO,
  tags: readonly string[]
) {
  branchHead = head;
  upstreams = remoteInfo.upstreams;
  branchPanel.setRemoteInfo(remoteInfo);
  branchPanel.setOptions(
    [
      ...branches.map((b) => ({ name: b.startsWith("remotes/") ? b.substring(8) : b, value: b })),
      ...tags.map((tag) => ({ name: tag, value: `${TAG_PREFIX}${tag}` }))
    ],
    head ?? ""
  );
  branchPanel.setHead(head, commitHead);
  setCount("branches", branches.filter((b) => !b.startsWith("remotes/")).length);
  renderHeader();
  sendMessage({
    command: "loadCommits",
    repo: currentRepo!,
    branchName: head ?? "",
    branches: [head ?? ""],
    maxCommits: GRAPH_COMMITS,
    showRemoteBranches: false,
    hard: true
  });
}

function loadCommits(next: GitCommitNode[], head: string | null) {
  commits = next;
  commitHead = head;
  const lookup: Record<string, number> = {};
  commits.forEach((node, i) => (lookup[node.hash] = i));
  graph.loadCommits(commits, commitHead, lookup);
  branchPanel.setHead(branchHead, commitHead);
  renderHeader();
  renderGraph();
}

function laneColour(index: number) {
  const colours = config.graphColours;
  return colours.length === 0 ? "" : colours[graph.getVertexColour(index) % colours.length];
}

function renderGraph() {
  const table = el("commitTable");
  const messageIndent = Math.max(graph.getWidth() + config.grid.offsetX, 0);
  table.style.setProperty("--message-indent", messageIndent + "px");
  table.innerHTML =
    "<table>" +
    renderCommitRows({
      commits,
      commitHead,
      branchHead,
      messageIndent,
      showCommitted: false,
      showId: false,
      config,
      avatars: {},
      vertexColour: (i) => graph.getVertexColour(i),
      laneColour
    }) +
    "</table>";
  // The lanes are drawn over the rows, so they follow the rows' real pitch.
  const rows = table.querySelectorAll<HTMLElement>("tr[data-id]");
  if (rows.length >= 2) {
    config.grid.y = rows[1].offsetTop - rows[0].offsetTop;
    config.grid.offsetY = rows[0].offsetTop + rows[0].offsetHeight / 2;
  } else if (rows.length === 1) {
    config.grid.offsetY = rows[0].offsetTop + rows[0].offsetHeight / 2;
  }
  graph.render(null);
  for (const row of Array.from(rows)) {
    row.title = row.querySelector(".description")?.textContent ?? "";
  }
}

// ---------- changes ----------

function renderChanges(next: GitWorkingTreeChange[], error: string | null) {
  changes = next;
  setCount("changes", new Set(changes.map((c) => c.path)).size);
  el("sbChangesList").innerHTML = renderChangesPanel(changes, error, closedFolders);
  const footer = el("sbChangesFooter");
  if (footer.childElementCount === 0) {
    footer.innerHTML = renderChangesFooter(state.message, state.amend);
    wireFooter();
  }
  wireChangesList();
}

function wireFooter() {
  const message = el("changesMessage") as HTMLTextAreaElement;
  const amend = el("changesAmend") as HTMLInputElement;
  message.addEventListener("input", () => {
    state.message = message.value;
    save();
  });
  message.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      commit();
    }
  });
  amend.addEventListener("change", () => {
    state.amend = amend.checked;
    save();
  });
  el("changesCommitBtn").addEventListener("click", () => commit());
}

function commit() {
  if (currentRepo === null) {
    return;
  }
  sendMessage({
    command: "commitChanges",
    repo: currentRepo,
    message: state.message,
    amend: state.amend
  });
}

function wireChangesList() {
  const list = el("sbChangesList");
  for (const folder of Array.from(list.querySelectorAll<HTMLElement>(".gitFolder"))) {
    folder.addEventListener("click", () => {
      const path = decodeURIComponent(folder.dataset.folderpath ?? "");
      if (closedFolders.has(path)) {
        closedFolders.delete(path);
      } else {
        closedFolders.add(path);
      }
      renderChanges(changes, null);
    });
  }
  for (const button of Array.from(list.querySelectorAll<HTMLElement>(".changesFileBtn"))) {
    button.addEventListener("click", (e: MouseEvent) => {
      e.stopPropagation();
      const row = button.closest(".changesFile") as HTMLElement;
      const path = row.dataset.path;
      if (path === undefined || currentRepo === null) {
        return;
      }
      const repo = currentRepo;
      if (button.dataset.action === "stage") {
        sendMessage({ command: "stageFiles", repo, files: [path] });
      } else if (button.dataset.action === "unstage") {
        sendMessage({ command: "unstageFiles", repo, files: [path] });
      } else {
        const untracked = row.dataset.status === "U";
        showConfirmationDialog(
          (untracked ? l10n.changesDiscardUntrackedConfirm : l10n.changesDiscardConfirm).replace(
            "{0}",
            `<b><i>${escapeHtml(path)}</i></b>`
          ),
          () => sendMessage({ command: "discardFiles", repo, files: [path], untracked }),
          null
        );
      }
    });
  }
  for (const row of Array.from(list.querySelectorAll<HTMLElement>(".changesFile"))) {
    row.addEventListener("click", () => {
      if (currentRepo !== null && row.dataset.path !== undefined) {
        sendMessage({
          command: "openFile",
          repo: currentRepo,
          filePath: row.dataset.path,
          hash: null
        });
      }
    });
  }
}

// ---------- actions ----------

function checkout(value: string, source: HTMLElement) {
  if (currentRepo === null || value.startsWith(TAG_PREFIX) || value === branchHead) {
    return;
  }
  const repo = currentRepo;
  if (value.startsWith("remotes/")) {
    const name = value.substring(8);
    showRefInputDialog(
      l10n.dialogCreateBranchTitle.replace("{0}", `<b><i>${escapeHtml(name)}</i></b>`),
      name.split("/").at(-1)!,
      l10n.checkoutBranch,
      (branchName) =>
        sendMessage({ command: "checkoutBranch", repo, branchName, remoteBranch: name }),
      source
    );
  } else {
    sendMessage({ command: "checkoutBranch", repo, branchName: value, remoteBranch: null });
  }
}

function afterAction(status: string | null, title: string) {
  if (status !== null) {
    showErrorDialog(title, status, null);
  }
  refresh();
}

window.addEventListener("message", (event: MessageEvent<ResponseMessage>) => {
  const msg = event.data;
  switch (msg.command) {
    case "loadRepos":
      loadRepos(msg.repos, msg.lastActiveRepo);
      break;
    case "loadBranches":
      if (msg.isRepo) {
        loadBranches(
          msg.branches,
          msg.head,
          {
            upstreams: msg.upstreams ?? {},
            remotes: msg.remotes ?? {},
            defaultRemote: msg.defaultRemote ?? null
          },
          msg.tags ?? []
        );
      }
      break;
    case "loadCommits":
      loadCommits(msg.commits, msg.head);
      break;
    case "workingTreeChanges":
      renderChanges(msg.changes, msg.error);
      break;
    case "repoInProgress":
      inProgressBanner.render(msg.state);
      break;
    case "refresh":
      refresh();
      break;
    case "commitChanges":
      if (msg.status === null) {
        state.message = "";
        state.amend = false;
        save();
        el("sbChangesFooter").replaceChildren();
      }
      afterAction(msg.status, l10n.changesUnableToCommit);
      break;
    case "stageFiles":
    case "unstageFiles":
    case "discardFiles":
      afterAction(msg.status, l10n.changesUnableToCommit);
      break;
    case "checkoutBranch":
      afterAction(msg.status, l10n.unableToCheckoutBranch);
      break;
    case "inProgressAction":
      afterAction(msg.status, l10n.changesUnableToCommit);
      break;
    case "remoteOperation":
      afterAction(msg.status, msg.operation);
      break;
  }
});

loadRepos(repos, viewState.lastActiveRepo);
