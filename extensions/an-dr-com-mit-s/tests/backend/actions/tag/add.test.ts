import * as cp from "node:child_process";
import * as fs from "node:fs";

import { addTag } from "@an-dr/commits-core/backend/actions/tag";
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

describe("addTag", () => {
  it("creates a lightweight tag at the given commit", async () => {
    await addTag(simpleGit(repo), {
      tagName: "v1.0-lw",
      commitHash,
      lightweight: true,
      message: "",
      force: false
    });

    const tagName = cp
      .execFileSync("git", ["tag", "-l", "v1.0-lw"], { cwd: repo })
      .toString()
      .trim();
    expect(tagName).toBe("v1.0-lw");
  });

  it("creates an annotated tag at the given commit", async () => {
    await addTag(simpleGit(repo), {
      tagName: "v1.0",
      commitHash,
      lightweight: false,
      message: "Release v1.0",
      force: false
    });

    const tagType = cp
      .execFileSync("git", ["cat-file", "-t", "v1.0"], { cwd: repo })
      .toString()
      .trim();
    expect(tagType).toBe("tag");
  });

  it("throws when the tag already exists", async () => {
    await expect(
      addTag(simpleGit(repo), {
        tagName: "v1.0-lw",
        commitHash,
        lightweight: true,
        message: "",
        force: false
      })
    ).rejects.toThrow();
  });

  it("throws when the commit hash is invalid", async () => {
    await expect(
      addTag(simpleGit(repo), {
        tagName: "v2.0",
        commitHash: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
        lightweight: true,
        message: "",
        force: false
      })
    ).rejects.toThrow();
  });
});
