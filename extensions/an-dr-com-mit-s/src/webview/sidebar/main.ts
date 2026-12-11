import type { GitCommitNode } from "@an-dr/commits-core-protocol/git";
import type { GitWorkingTreeChange } from "@an-dr/commits-core-protocol/models";
import type { GitRepoSet, ResponseMessage } from "@an-dr/commits-core-protocol/types";
import { ChangesCard } from "@an-dr/commits-core-ui-widgets/changesCard";
import type { CommitDraft } from "@an-dr/commits-core-ui-widgets/changesPanelRender";
import { closeOverlay, CommitComposer } from "@an-dr/commits-core-ui-widgets/commitComposer";
import { showConfirmationDialog, showErrorDialog } from "@an-dr/commits-core-ui-widgets/dialog";
import { Dropdown } from "@an-dr/commits-core-ui-widgets/dropdown";
import type { FileLayout } from "@an-dr/commits-core-ui-widgets/fileTree";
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
  /** Tree or flat list in the Changes card. */
  filesLayout: FileLayout;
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
  amend: saved?.amend ?? false,
  filesLayout: saved?.filesLayout === "list" ? "list" : "tree"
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
// The count badge on the shared changes card wears the graph's first colour,
// as it does in the graph tab.
document.body.style.setProperty("--git-graph-primary", branchColour() || "#6ba2f2");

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

/**
 * The shared Changes card, which owns its folding, layout switch, and row
 * buttons; this page supplies only what the sidebar does with them.
 */
let changesCard: ChangesCard | null = null;

function getChangesCard(): ChangesCard {
  changesCard ??= new ChangesCard(
    el("sbChanges"),
    {
      changeIndex: (action, change) => {
        if (currentRepo === null) {
          return;
        }
        const repo = currentRepo;
        const files = [change.path];
        if (action === "stage") {
          sendMessage({ command: "stageFiles", repo, files });
        } else if (action === "unstage") {
          sendMessage({ command: "unstageFiles", repo, files });
        } else {
          sendMessage({ command: "discardFiles", repo, files, untracked: change.status === "U" });
        }
      },
      // An editor host opens the file itself, where it can be edited.
      open: (change) => {
        if (currentRepo !== null) {
          sendMessage({ command: "openFile", repo: currentRepo, filePath: change.path, hash: null });
        }
      },
      layoutChanged: (layout) => {
        state.filesLayout = layout;
        save();
      }
    },
    state.filesLayout
  );
  return changesCard;
}

function renderChanges(next: GitWorkingTreeChange[], error: string | null) {
  changes = next;
  getChangesCard().render(changes, error);
  // The form is painted once and then kept, so a refresh never interrupts typing.
  if (el("sbCommitForm").childElementCount === 0) {
    composer.render();
  }
}

/** The commit form; it keeps its draft in this page's saved state. */
const composer = new CommitComposer(
  {
    context: () => ({ repo: currentRepo, branch: branchHead, head: headCommit?.hash ?? null, changes }),
    paint: (html) => {
      el("sbCommitForm").innerHTML = html;
    },
    changed: () => {
      state.amend = composer.amend;
      save();
    }
  },
  state.draft,
  state.amend
);

// The author window is the only overlay here; a backdrop click or Escape closes it.
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).id === "ncdOverlay" || (e.target as Element).closest?.("[data-ncd-action=closeModal]")) {
    closeOverlay();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeOverlay();
  }
});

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
      composer.consumeAmendDetails(msg.commitDetails);
      break;
    case "workingTreeChanges":
      renderChanges(msg.changes, msg.error);
      break;
    case "authorIdentity":
      composer.setIdentity(msg.name, msg.email, msg.nameScope, msg.error);
      composer.render();
      break;
    case "setAuthorIdentity":
      composer.afterSetIdentity(msg.status, l10n.ncdUnableToSetAuthor);
      break;
    case "repoInProgress":
      inProgressBanner.render(msg.state);
      break;
    case "refresh":
      refresh();
      break;
    case "commitChanges":
      if (msg.status === null) {
        composer.reset();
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
