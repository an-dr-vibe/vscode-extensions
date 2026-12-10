import type { GitCommitNode } from "@an-dr/commits-core-protocol/git";
import type { GitWorkingTreeChange } from "@an-dr/commits-core-protocol/models";
import type { GitRepoSet, ResponseMessage } from "@an-dr/commits-core-protocol/types";
import {
  type CommitDraft,
  joinCommitMessage,
  renderChangesPanel,
  splitCommitMessage,
  wireChangesFooter
} from "@an-dr/commits-core-ui-widgets/changesPanelRender";
import {
  type AuthorForm,
  type DockAuthor,
  renderAuthorModal,
  renderWorkingTreeDock,
  TITLE_HARD_LIMIT,
  titleCounterClass
} from "@an-dr/commits-core-ui-widgets/commitDetailsDock";
import { showConfirmationDialog, showErrorDialog } from "@an-dr/commits-core-ui-widgets/dialog";
import { Dropdown } from "@an-dr/commits-core-ui-widgets/dropdown";
import { RepoInProgressBanner } from "@an-dr/commits-core-ui-widgets/repoInProgressBanner";
import { repoDropdownOptions } from "@an-dr/commits-core-ui-widgets/repoOptions";
import { abbrevCommit } from "@an-dr/commits-core-ui-widgets/utils/git";
import { sendMessage, setWebviewHost } from "@an-dr/commits-core-ui-widgets/utils/host";
import { escapeHtml } from "@an-dr/commits-core-ui-widgets/utils/html";

/**
 * The Commits sidebar: a source-control page for one repository.
 *
 * Top to bottom it shows the repository selector, the checked-out branch with
 * its ahead/behind counts and remote buttons, the commit HEAD points at, the
 * working-tree changes, and the commit form. Branches and history live in the
 * graph tab. The widgets and host messages are the graph tab's own.
 */

/** View state of this page, kept across reloads through the webview state. */
interface SidebarState {
  draft: CommitDraft;
  amend: boolean;
}

/** Ahead/behind of the status bar's repository, which the host posts to this page. */
interface HeadStatusMessage {
  command: "sidebarHeadStatus";
  repo: string | null;
  sync: { ahead: number; behind: number } | null;
}

const api = acquireVsCodeApi();
const saved = api.getState() as unknown as Partial<SidebarState> | null;
const state: SidebarState = {
  draft: { title: saved?.draft?.title ?? "", body: saved?.draft?.body ?? "" },
  amend: saved?.amend ?? false
};
const save = () => api.setState(state as unknown as WebViewState);

setWebviewHost({
  postMessage: (message) => api.postMessage(message),
  getState: () => api.getState(),
  setState: (s) => api.setState(s),
  getStyleValue: (name) => document.documentElement.style.getPropertyValue(name)
});

let repos: GitRepoSet = viewState.repos;
let currentRepo: string | null = null;
let branchHead: string | null = null;
let headCommit: GitCommitNode | null = null;
let sync: HeadStatusMessage["sync"] = null;
let changes: GitWorkingTreeChange[] = [];
/** The HEAD whose message amend asked for, until its details arrive. */
let amendFillHash: string | null = null;
let fillDraft: (draft: CommitDraft) => void = () => {};
/** The identity Git would commit as here, once read. */
let identity: { name: string; email: string; scope: string | null } | null = null;
/** An author for the next commit only, set from the author window. */
let authorOverride: { name: string; email: string } | null = null;
/** Whether the description shows its rendered Markdown instead of the editor. */
let bodyPreview = false;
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

const inProgressBanner = new RepoInProgressBanner((type, action) => {
  const run = () => sendMessage({ command: "inProgressAction", operationType: type, action });
  if (action === "abort" && viewState.confirmAbortRepoInProgress) {
    showConfirmationDialog(l10n.repoInProgressAbortConfirm.replace("{0}", type), run, null);
  } else {
    run();
  }
});

// ---------- branch row and current commit ----------

// Push is the only remote action here: the sidebar never switches branches,
// so it has nothing to fetch or pull for. The button wears the branch's colour
// while HEAD has commits its upstream lacks, and greys out once all is pushed.
const pushButton = el("sbPush") as HTMLButtonElement;
pushButton.innerHTML = '<i class="ti ti-arrow-up"></i>';
pushButton.addEventListener("click", () => {
  if (!pushButton.disabled) {
    sendMessage({ command: "remoteOperation", operation: "push" });
  }
});

/**
 * Shows the hash only while the branch name fits whole beside it: on a narrow
 * sidebar the hash gives way so the pill and the push button keep their room.
 */
function fitBranchRow() {
  const hash = el("sbHeadHash");
  hash.classList.remove("hidden");
  const name = el("sbHeadBranch").querySelector<HTMLElement>(".gitRefName");
  if (name !== null && name.scrollWidth > name.clientWidth) {
    hash.classList.add("hidden");
  }
}
new ResizeObserver(() => fitBranchRow()).observe(el("sbBranchRow"));

/** The graph's first lane colour, where the checked-out branch normally runs. */
const branchColour = () => viewState.graphColours[0] ?? "";

function renderBranchRow() {
  const label = branchHead ?? (headCommit !== null ? abbrevCommit(headCommit.hash) : "");
  // The same pill the graph tab draws for the checked-out branch.
  el("sbHeadBranch").innerHTML =
    label === ""
      ? ""
      : `<span class="gitRef head active" style="--git-graph-color:${escapeHtml(branchColour())}"` +
        ` title="${escapeHtml(label)}"><span class="gitRefName">${escapeHtml(label)}</span></span>`;
  el("sbHeadHash").textContent = headCommit === null ? "" : abbrevCommit(headCommit.hash);
  el("sbHeadHash").title = headCommit?.hash ?? "";
  fitBranchRow();

  // A branch without an upstream has everything to push; a detached HEAD has
  // no branch to push at all.
  const unpushed = branchHead !== null && (sync === null || sync.ahead > 0);
  pushButton.disabled = !unpushed;
  pushButton.classList.toggle("unpushed", unpushed);
  pushButton.style.setProperty("--git-graph-color", branchColour());
  pushButton.title = unpushed
    ? sync === null
      ? (pushButton.dataset.titleNoUpstream ?? "")
      : (pushButton.dataset.titleAhead ?? "").replace("{0}", String(sync.ahead))
    : (pushButton.dataset.titlePushed ?? "");
}
function renderHeadCommit() {
  const box = el("sbHeadCommit");
  if (headCommit === null) {
    box.innerHTML = "";
    return;
  }
  const date = new Date(headCommit.date * 1000);
  const title = headCommit.message.split("\n")[0];
  box.title = `${headCommit.hash}\n${headCommit.author} <${headCommit.email}>\n${date.toLocaleString()}`;
  box.innerHTML = `<div class="sbHeadCommitTitle">${escapeHtml(title)}</div>`;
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
  sync = null;
  repoDropdown.setSelected(repo);
  sendMessage({ command: "selectRepo", repo });
  refresh();
}

function refresh() {
  if (currentRepo === null) {
    return;
  }
  sendMessage({ command: "loadBranches", showRemoteBranches: false, hard: true });
  sendMessage({ command: "workingTreeChanges", repo: currentRepo });
  sendMessage({ command: "authorIdentity", repo: currentRepo });
  sendMessage({ command: "repoInProgress" });
}

function loadBranches(head: string | null) {
  branchHead = head;
  renderBranchRow();
  // Only HEAD's own commit is shown, so one is all the page asks for.
  sendMessage({
    command: "loadCommits",
    repo: currentRepo!,
    branchName: head ?? "",
    branches: [head ?? ""],
    maxCommits: 1,
    showRemoteBranches: false,
    hard: true
  });
}

function loadCommits(next: GitCommitNode[], head: string | null) {
  headCommit = next.find((node) => node.hash === head) ?? next[0] ?? null;
  renderBranchRow();
  renderHeadCommit();
}

// ---------- changes ----------

function renderChanges(next: GitWorkingTreeChange[], error: string | null) {
  changes = next;
  const count = new Set(changes.map((c) => c.path)).size;
  el("sbChangesCount").textContent = count === 0 ? "" : String(count);
  el("sbChangesList").innerHTML = renderChangesPanel(changes, error, closedFolders);
  // The form is painted once and then kept, so a refresh never interrupts typing.
  if (el("sbCommitForm").childElementCount === 0) {
    renderForm();
  }
  wireChangesList();
}

/** Who the next commit would be recorded as: the one-off author, else the configured one. */
function formAuthor(): DockAuthor | null {
  if (authorOverride !== null) {
    return { ...authorOverride, source: "commit" };
  }
  return identity === null
    ? null
    : { name: identity.name, email: identity.email, source: identity.scope };
}

/** Paints the graph tab's commit form for the current draft, author, and counts. */
function renderForm() {
  el("sbCommitForm").innerHTML = renderWorkingTreeDock({
    draft: state.draft,
    amend: state.amend,
    branch: branchHead,
    head: headCommit?.hash ?? null,
    staged: changes.filter((change) => change.staged).length,
    unstaged: changes.filter((change) => !change.staged).length,
    author: formAuthor(),
    preview: bodyPreview
  });
  wireForm();
  fitBodyEditor();
}

/** Grows the description editor with its text, up to the stylesheet's cap. */
function fitBodyEditor() {
  const body = document.getElementById("changesBody") as HTMLTextAreaElement | null;
  if (body !== null) {
    body.style.height = "auto";
    body.style.height = body.scrollHeight + 2 + "px";
  }
}

function closeOverlay() {
  document.getElementById("ncdOverlay")?.remove();
}

/** Opens the author window, starting from whoever the next commit would be recorded as. */
function openAuthorModal() {
  const author = formAuthor();
  const form: AuthorForm = {
    name: author?.name ?? "",
    email: author?.email ?? "",
    scope: authorOverride !== null ? "commit" : author?.source === "global" ? "global" : "local"
  };
  closeOverlay();
  const overlay = document.createElement("div");
  overlay.id = "ncdOverlay";
  overlay.innerHTML = renderAuthorModal(form);
  document.body.appendChild(overlay);
  document.getElementById("ncdAuthorName")?.focus();
}

/** The trimmed text of an input, or empty when it is not on the page. */
function inputValue(id: string): string {
  return (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
}

/** Applies the author window: a one-off author for the next commit, or a config write. */
function saveAuthor() {
  const name = inputValue("ncdAuthorName");
  const email = inputValue("ncdAuthorEmail");
  const scope =
    document.querySelector<HTMLInputElement>("input[name=ncdAuthorScope]:checked")?.value ??
    "local";
  if (name === "" || email === "" || currentRepo === null) {
    document.getElementById(name === "" ? "ncdAuthorName" : "ncdAuthorEmail")?.focus();
    return;
  }
  closeOverlay();
  if (scope === "commit") {
    authorOverride = { name, email };
    renderForm();
    return;
  }
  authorOverride = null;
  sendMessage({
    command: "setAuthorIdentity",
    repo: currentRepo,
    name,
    email,
    scope: scope === "global" ? "global" : "local"
  });
}

// The form and its windows are re-rendered, so their buttons are routed here.
document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement;
  if (target.id === "ncdOverlay") {
    closeOverlay();
    return;
  }
  const button = target.closest<HTMLElement>("[data-ncd-action]");
  switch (button?.dataset.ncdAction) {
    case "writeBody":
    case "previewBody":
      bodyPreview = button.dataset.ncdAction === "previewBody";
      renderForm();
      break;
    case "editAuthor":
      openAuthorModal();
      break;
    case "saveAuthor":
      saveAuthor();
      break;
    case "resetAuthor":
      authorOverride = null;
      closeOverlay();
      renderForm();
      break;
    case "closeModal":
      closeOverlay();
      break;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.getElementById("ncdOverlay") !== null) {
    closeOverlay();
  } else if (e.key === "Enter" && (e.target as HTMLElement).closest(".ncdAuthorModal") !== null) {
    e.preventDefault();
    saveAuthor();
  }
});
document.addEventListener("input", (e) => {
  const target = e.target as HTMLElement;
  if (target.id === "changesBody") {
    fitBodyEditor();
  }
  const counter = document.getElementById("ncdTitleCounter");
  if (target.id === "changesTitle" && counter !== null) {
    const title = (target as HTMLInputElement).value;
    counter.textContent = `${title.trim().length}/${TITLE_HARD_LIMIT}`;
    counter.className = "ncdCounter" + titleCounterClass(title);
  }
});

function wireForm() {
  const footer = wireChangesFooter({
    draft: state.draft,
    onChange: (_draft, amend) => {
      state.amend = amend;
      save();
    },
    onCommit: () => commit(),
    onAmendChecked: () => {
      if (currentRepo === null || headCommit === null) {
        return;
      }
      amendFillHash = headCommit.hash;
      sendMessage({ command: "commitDetails", repo: currentRepo, commitHash: headCommit.hash });
    }
  });
  fillDraft = footer.fillDraft;
}

function commit() {
  if (currentRepo === null || state.draft.title.trim() === "") {
    return;
  }
  sendMessage({
    command: "commitChanges",
    repo: currentRepo,
    message: joinCommitMessage(state.draft),
    amend: state.amend,
    ...(authorOverride === null
      ? {}
      : { author: `${authorOverride.name} <${authorOverride.email}>` })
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

// ---------- messages ----------

function afterAction(status: string | null, title: string) {
  if (status !== null) {
    showErrorDialog(title, status, null);
  }
  refresh();
}

window.addEventListener("message", (event: MessageEvent<ResponseMessage | HeadStatusMessage>) => {
  const msg = event.data;
  switch (msg.command) {
    case "sidebarHeadStatus":
      if (msg.repo === currentRepo) {
        sync = msg.sync;
        renderBranchRow();
      }
      break;
    case "loadRepos":
      loadRepos(msg.repos, msg.lastActiveRepo);
      break;
    case "loadBranches":
      if (msg.isRepo) {
        loadBranches(msg.head);
      }
      break;
    case "loadCommits":
      loadCommits(msg.commits, msg.head);
      break;
    case "commitDetails":
      if (msg.commitDetails !== null && msg.commitDetails.hash === amendFillHash) {
        amendFillHash = null;
        fillDraft(splitCommitMessage(msg.commitDetails.body));
      }
      break;
    case "workingTreeChanges":
      renderChanges(msg.changes, msg.error);
      break;
    case "authorIdentity":
      identity = { name: msg.name, email: msg.email, scope: msg.nameScope };
      renderForm();
      break;
    case "setAuthorIdentity":
      if (msg.status !== null) {
        showErrorDialog(l10n.ncdUnableToSetAuthor, msg.status, null);
      }
      if (currentRepo !== null) {
        sendMessage({ command: "authorIdentity", repo: currentRepo });
      }
      break;
    case "repoInProgress":
      inProgressBanner.render(msg.state);
      break;
    case "refresh":
      refresh();
      break;
    case "commitChanges":
      if (msg.status === null) {
        state.draft = { title: "", body: "" };
        state.amend = false;
        authorOverride = null;
        bodyPreview = false;
        save();
        el("sbCommitForm").replaceChildren();
      }
      afterAction(msg.status, l10n.changesUnableToCommit);
      break;
    case "stageFiles":
    case "unstageFiles":
    case "discardFiles":
      afterAction(msg.status, l10n.changesUnableToCommit);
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
