import * as cp from "node:child_process";
import * as fs from "node:fs";

import { deleteRemoteBranch, pullBranch } from "@an-dr/commits-core-backend/actions/remote";
import { updateSubmodules } from "@an-dr/commits-core-backend/actions/submodule";
import { loadCommits } from "@an-dr/commits-core-backend/queries/loadCommits";
import { submoduleStatus } from "@an-dr/commits-core-backend/queries/submoduleStatus";
import { simpleGit } from "simple-git";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { git, makeRepo } from "@tests/backend/helpers";

const out = (args: string[], cwd: string) =>
  cp.execFileSync("git", args, { cwd }).toString().trim();

let upstream: string;
let repo: string;

beforeEach(() => {
  upstream = makeRepo();
  repo = makeRepo();
  git(["remote", "add", "origin", upstream], repo);
  git(["fetch", "origin"], repo);
  git(["reset", "--hard", "origin/main"], repo);
});

afterEach(() => {
  fs.rmSync(upstream, { recursive: true, force: true });
  fs.rmSync(repo, { recursive: true, force: true });
});

describe("pullBranch and deleteRemoteBranch", () => {
  it("pulls a named remote branch into the checked-out one", async () => {
    git(["commit", "--allow-empty", "-m", "ahead"], upstream);

    await pullBranch(simpleGit(repo), "origin", "main");

    expect(out(["log", "-1", "--format=%s"], repo)).toBe("ahead");
  });

  it("deletes a branch on the remote", async () => {
    git(["branch", "gone"], upstream);

    await deleteRemoteBranch(simpleGit(repo), "origin", "gone");

    expect(out(["branch", "--list", "gone"], upstream)).toBe("");
  });
});

describe("submodules", () => {
  it("reports an uninitialized submodule and initializes it", async () => {
    git(["-c", "protocol.file.allow=always", "submodule", "add", upstream, "sub"], repo);
    git(["commit", "-m", "add sub"], repo);
    git(["submodule", "deinit", "-f", "sub"], repo);

    expect(await submoduleStatus(simpleGit(repo))).toEqual([
      { path: "sub", state: "uninitialized" }
    ]);

    // A local file URL stands in for the remote; Git refuses that transport by default.
    git(["config", "protocol.file.allow", "always"], repo);
    await updateSubmodules(simpleGit(repo));

    expect(await submoduleStatus(simpleGit(repo))).toEqual([{ path: "sub", state: "upToDate" }]);
  });

  it("reports none for a repository without submodules", async () => {
    expect(await submoduleStatus(simpleGit(repo))).toEqual([]);
  });
});

describe("loadCommits with several branches", () => {
  it("walks every selected branch and nothing else", async () => {
    for (const branch of ["a", "b", "c"]) {
      git(["checkout", "-q", "-b", branch, "main"], repo);
      git(["commit", "--allow-empty", "-m", `on ${branch}`], repo);
    }

    const result = await loadCommits(simpleGit(repo), {
      branchName: "a",
      branches: ["a", "b"],
      maxCommits: 50,
      showRemoteBranches: false,
      hard: true,
      dateType: "Author Date",
      showUncommittedChanges: false
    });

    const messages = result.commits.map((c) => c.message);
    expect(messages).toContain("on a");
    expect(messages).toContain("on b");
    expect(messages).not.toContain("on c");
  });
});
