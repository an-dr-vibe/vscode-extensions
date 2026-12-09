import { createGit } from "@an-dr/commits-core-backend/gitClient";
import { submoduleStatus } from "@an-dr/commits-core-backend/queries/submoduleStatus";
import { isGitRepository } from "@an-dr/commits-core-backend/utils/git";
import { getPathFromStr } from "@an-dr/commits-core-backend/utils/path";
import { evalPromises } from "@an-dr/commits-core-backend/utils/promise";
import type { SubmoduleView } from "@an-dr/commits-core-protocol/models";
import { GitRepoSet, GitRepoState } from "@an-dr/commits-core-protocol/types";

import { Config } from "@/config";
import { ExtensionState } from "@/extensionState";
import { StatusBarItem } from "@/statusBarItem";
import { getSortedRepositoryPaths } from "@/utils";

function sortRepos(repos: GitRepoSet) {
  const sorted: GitRepoSet = {};
  for (const repo of getSortedRepositoryPaths(repos)) {
    sorted[repo] = repos[repo];
  }
  return sorted;
}

/** The paths no other listed path contains. */
function outermost(paths: string[]) {
  return paths.filter((path) => !paths.some((other) => path.startsWith(other + "/")));
}

/**
 * Gives each repository the nesting its row should show.
 *
 * Only submodules indent, by what their root's recursive scan reports: a clone
 * that merely sits inside another repository is its own project and stays at
 * the left margin. Shorter roots go first and a row placed once is not placed
 * again, because the outermost scan knows every level while a nested
 * repository's own scan would restart its submodules at depth 1.
 */
export function nestRepos(repos: GitRepoSet, submodules: ReadonlyMap<string, SubmoduleView[]>) {
  const nested: GitRepoSet = {};
  for (const [path, state] of Object.entries(repos)) {
    const { submodule: _submodule, ...rest } = state;
    nested[path] = { ...rest, depth: 0 };
  }
  const placed = new Set<string>();
  const roots = [...submodules.keys()].toSorted((a, b) => a.length - b.length);
  for (const root of roots) {
    if (placed.has(root) || nested[root] === undefined) {
      continue;
    }
    const found = submodules.get(root) ?? [];
    for (const submodule of found) {
      const path = `${root}/${submodule.path}`;
      if (placed.has(path) || nested[path] === undefined) {
        continue;
      }
      placed.add(path);
      const nesting = found.filter(
        (other) => other.path !== submodule.path && submodule.path.startsWith(other.path + "/")
      ).length;
      nested[path] = { ...nested[path], depth: nesting + 1, submodule: submodule.state };
    }
  }
  return nested;
}

export function createRepoManager(
  extensionState: ExtensionState,
  statusBarItem: StatusBarItem,
  config: Config
) {
  let repos = extensionState.getRepos();
  // Repositories the user added by hand this session. They are not saved: the
  // list shows what the open folders hold, not every repository ever opened.
  const externalRepos = new Set<string>();
  const submodules = new Map<string, SubmoduleView[]>();
  const scannedRoots = new Set<string>();
  const repoListeners = new Set<(repos: GitRepoSet) => void>();

  function setRepos(repoDirs: string[]) {
    const next: GitRepoSet = {};
    for (const repo of [...repoDirs, ...externalRepos]) {
      next[repo] = repos[repo] ?? { columnWidths: null };
    }
    repos = next;
    extensionState.saveRepos(repos);
    // A rescan of the workspace may have changed any tree, so each root is
    // asked again on the next publish.
    scannedRoots.clear();
  }

  /**
   * The listed repositories plus every submodule their scans found. The
   * repository search stops at the first repository on a path, so a
   * workspace repository's submodules reach the list only through its scan.
   */
  function withSubmodules(): GitRepoSet {
    const all: GitRepoSet = { ...repos };
    for (const [root, found] of submodules) {
      if (repos[root] === undefined) {
        continue;
      }
      for (const submodule of found) {
        const path = `${root}/${submodule.path}`;
        all[path] ??= { columnWidths: null };
      }
    }
    return all;
  }

  function getRepos() {
    return sortRepos(nestRepos(withSubmodules(), submodules));
  }

  /**
   * Scans each outermost repository for its submodules, recursively. Its
   * submodules are listed under it from the result, and a nested repository's
   * own scan is not needed because the outermost one reports every level.
   */
  function scanSubmodules() {
    for (const root of outermost(Object.keys(repos))) {
      if (scannedRoots.has(root)) {
        continue;
      }
      scannedRoots.add(root);
      void submoduleStatus(createGit(root, config.gitPath())).then((found) => {
        const before = JSON.stringify(submodules.get(root) ?? []);
        submodules.set(root, found);
        if (JSON.stringify(found) !== before && repos[root] !== undefined) {
          publish();
        }
      });
    }
  }

  /**
   * Finds the known repository containing a file, preferring the deepest match
   * so a file inside a nested repository resolves to that one rather than its
   * parent.
   */
  function getRepoContainingFile(filePath: string) {
    const normalized = getPathFromStr(filePath);
    let match: string | null = null;
    for (const repo of Object.keys(withSubmodules())) {
      const root = getPathFromStr(repo);
      if (
        (normalized === root || normalized.startsWith(root + "/")) &&
        (match === null || root.length > match.length)
      ) {
        match = repo;
      }
    }
    return match;
  }

  function sendRepos() {
    scanSubmodules();
    publish();
  }

  function publish() {
    const sorted = getRepos();
    const numRepos = Object.keys(sorted).length;
    statusBarItem.setNumRepos(numRepos);
    for (const listener of repoListeners) {
      listener(sorted);
    }
  }

  /** Subscribes to published repository-list changes. */
  function onDidChangeRepos(listener: (repos: GitRepoSet) => void) {
    repoListeners.add(listener);
    return { dispose: () => repoListeners.delete(listener) };
  }

  function removeRepo(repo: string) {
    delete repos[repo];
    externalRepos.delete(repo);
    submodules.delete(repo);
    scannedRoots.delete(repo);
    extensionState.saveRepos(repos);
  }

  function isDirectoryWithinRepos(path: string) {
    const repoPaths = Object.keys(repos);
    for (let i = 0; i < repoPaths.length; i++) {
      if (path === repoPaths[i] || path.startsWith(repoPaths[i] + "/")) {
        return true;
      }
    }
    return false;
  }

  function addRepo(repo: string, external = false) {
    if (external) {
      externalRepos.add(repo);
    }
    if (repos[repo]) {
      return false;
    }
    repos[repo] = { columnWidths: null };
    extensionState.saveRepos(repos);
    return true;
  }

  function removeReposWithinFolder(path: string) {
    const pathFolder = path + "/";
    const repoPaths = Object.keys(repos);
    let changes = false;
    for (let i = 0; i < repoPaths.length; i++) {
      if (repoPaths[i] === path || repoPaths[i].startsWith(pathFolder)) {
        removeRepo(repoPaths[i]);
        changes = true;
      }
    }
    return changes;
  }

  function setRepoState(repo: string, state: GitRepoState) {
    // Nesting is worked out on every publish, never stored with the state.
    const { depth: _depth, submodule: _submodule, ...rest } = state;
    repos[repo] = rest;
    extensionState.saveRepos(repos);
  }

  function checkReposExist() {
    return new Promise<boolean>((resolve) => {
      const repoPaths = Object.keys(repos);
      let changes = false;
      evalPromises(repoPaths, 3, (path) => isGitRepository(path, config.gitPath())).then(
        (results) => {
          for (let i = 0; i < repoPaths.length; i++) {
            if (!results[i]) {
              removeRepo(repoPaths[i]);
              changes = true;
            }
          }
          if (changes) {
            sendRepos();
          }
          resolve(changes);
        }
      );
    });
  }

  return {
    onDidChangeRepos,
    isDirectoryWithinRepos,
    getRepos,
    getRepoContainingFile,
    sendRepos,
    setRepos,
    addRepo,
    removeRepo,
    removeReposWithinFolder,
    setRepoState,
    checkReposExist
  };
}

export type RepoManager = ReturnType<typeof createRepoManager>;
