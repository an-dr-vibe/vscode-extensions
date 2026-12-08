import * as cp from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  commitChanges,
  discardFiles,
  stageFiles,
  unstageFiles
} from "@an-dr/commits-core/backend/actions/workingTree";
import { fullDiffContent } from "@an-dr/commits-core/backend/queries/fullDiffContent";
import { workingTreeChanges } from "@an-dr/commits-core/backend/queries/workingTreeChanges";
import { simpleGit } from "simple-git";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { makeRepo } from "@tests/backend/helpers";

let repo: string;

beforeEach(() => {
  repo = makeRepo();
});

afterEach(() => {
  fs.rmSync(repo, { recursive: true, force: true });
});

function write(file: string, content: string) {
  fs.writeFileSync(path.join(repo, file), content);
}

function rows() {
  return workingTreeChanges(simpleGit(repo)).then((r) =>
    r.changes.map((c) => `${c.staged ? "S" : "W"}:${c.status}:${c.path}`)
  );
}

describe("working-tree actions", () => {
  it("stages, unstages and commits a modified file", async () => {
    write("f", "changed");
    expect(await rows()).toEqual(["W:M:f"]);

    await stageFiles(simpleGit(repo), { files: ["f"] });
    expect(await rows()).toEqual(["S:M:f"]);

    await unstageFiles(simpleGit(repo), { files: ["f"] });
    expect(await rows()).toEqual(["W:M:f"]);

    await stageFiles(simpleGit(repo), { files: ["f"] });
    await commitChanges(simpleGit(repo), { message: "  update f  ", amend: false });
    expect(await rows()).toEqual([]);
    const subject = cp.execFileSync("git", ["log", "-1", "--format=%s"], { cwd: repo });
    expect(subject.toString().trim()).toBe("update f");
  });

  it("discards a tracked change and deletes an untracked file", async () => {
    write("f", "changed");
    write("new.txt", "new");
    expect(await rows()).toEqual(["W:M:f", "W:U:new.txt"]);

    await discardFiles(simpleGit(repo), { files: ["f"], untracked: false });
    await discardFiles(simpleGit(repo), { files: ["new.txt"], untracked: true });

    expect(await rows()).toEqual([]);
    expect(fs.readFileSync(path.join(repo, "f"), "utf8")).toBe("x");
    expect(fs.existsSync(path.join(repo, "new.txt"))).toBe(false);
  });

  it("refuses an empty commit message and an empty file list", async () => {
    await expect(commitChanges(simpleGit(repo), { message: " ", amend: false })).rejects.toThrow(
      "A commit needs a message."
    );
    await expect(stageFiles(simpleGit(repo), { files: [""] })).rejects.toThrow("Nothing to do.");
  });

  it("never reads a file name as an option", async () => {
    write("--force", "odd");
    await stageFiles(simpleGit(repo), { files: ["--force"] });
    expect(await rows()).toEqual(["S:A:--force"]);
  });
});

describe("fullDiffContent for the uncommitted row", () => {
  const request = (staged: boolean) => ({
    repo,
    fromHash: "*",
    toHash: "*",
    oldFilePath: "f",
    newFilePath: "f",
    type: "M" as const,
    staged
  });

  it("compares HEAD with the index on the staged side", async () => {
    write("f", "staged");
    await stageFiles(simpleGit(repo), { files: ["f"] });
    write("f", "working");

    const result = await fullDiffContent(simpleGit(repo), request(true));

    expect(result.oldContent).toBe("x");
    expect(result.newContent).toBe("staged");
    expect(result.diff).toContain("+staged");
  });

  it("compares the index with the working tree on the unstaged side", async () => {
    write("f", "staged");
    await stageFiles(simpleGit(repo), { files: ["f"] });
    write("f", "working");

    const result = await fullDiffContent(simpleGit(repo), request(false));

    expect(result.oldContent).toBe("staged");
    expect(result.newContent).toBe("working");
    expect(result.diff).toContain("+working");
  });
});
