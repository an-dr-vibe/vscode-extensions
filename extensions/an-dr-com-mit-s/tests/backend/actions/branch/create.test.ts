import * as cp from "node:child_process";
import * as fs from "node:fs";

import { createBranch } from "@an-dr/commits-core/backend/actions/branch";
import { simpleGit } from "simple-git";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { makeRepo } from "@tests/backend/helpers";

let repo: string;
let commitHash: string;

beforeAll(() => {
  repo = makeRepo();
  commitHash = cp.execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo }).toString().trim();
});

afterAll(() => {
  fs.rmSync(repo, { recursive: true, force: true });
});

describe("createBranch", () => {
  it("creates a new branch at the given commit", async () => {
    await createBranch(simpleGit(repo), {
      branchName: "new-branch",
      commitHash,
      force: false
    });

    const listed = cp
      .execFileSync("git", ["branch", "--list", "new-branch"], { cwd: repo })
      .toString()
      .trim();
    expect(listed).toBe("new-branch");
  });

  it("throws when the branch already exists", async () => {
    await expect(
      createBranch(simpleGit(repo), { branchName: "main", commitHash, force: false })
    ).rejects.toThrow();
  });

  it("moves an existing branch when forced", async () => {
    await createBranch(simpleGit(repo), { branchName: "moved", commitHash, force: false });
    cp.execFileSync("git", ["commit", "--allow-empty", "-m", "next"], { cwd: repo });
    const next = cp.execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo }).toString().trim();

    await createBranch(simpleGit(repo), { branchName: "moved", commitHash: next, force: true });

    const moved = cp.execFileSync("git", ["rev-parse", "moved"], { cwd: repo }).toString().trim();
    expect(moved).toBe(next);
  });

  it("throws when the commit hash is invalid", async () => {
    await expect(
      createBranch(simpleGit(repo), {
        branchName: "bad-branch",
        commitHash: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
        force: false
      })
    ).rejects.toThrow();
  });
});
