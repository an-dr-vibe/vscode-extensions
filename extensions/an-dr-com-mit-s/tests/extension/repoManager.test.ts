import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createRepoManager, nestRepos } from "@/repoManager";

describe("nestRepos", () => {
  it("indents submodules under the outermost root's scan", () => {
    const repos = {
      "C:/suite": { columnWidths: null },
      "C:/suite/app": { columnWidths: null },
      "C:/suite/app/vendor/lib": { columnWidths: null },
      "C:/suite/clone": { columnWidths: null }
    };
    const submodules = new Map([
      [
        "C:/suite",
        [
          { path: "app", state: "upToDate" as const },
          { path: "app/vendor/lib", state: "outOfDate" as const }
        ]
      ],
      // The nested repository's own scan must not pull its child back to depth 1.
      ["C:/suite/app", [{ path: "vendor/lib", state: "upToDate" as const }]]
    ]);

    expect(nestRepos(repos, submodules)).toEqual({
      "C:/suite": { columnWidths: null, depth: 0 },
      "C:/suite/app": { columnWidths: null, depth: 1, submodule: "upToDate" },
      "C:/suite/app/vendor/lib": { columnWidths: null, depth: 2, submodule: "outOfDate" },
      "C:/suite/clone": { columnWidths: null, depth: 0 }
    });
  });

  it("adds no rows for submodules that are not listed", () => {
    const nested = nestRepos(
      { "C:/repo": { columnWidths: null } },
      new Map([["C:/repo", [{ path: "missing", state: "uninitialized" as const }]]])
    );
    expect(Object.keys(nested)).toEqual(["C:/repo"]);
  });
});

/** Runs Git in a folder, allowing local file:// submodules for the fixture. */
function git(cwd: string, ...args: string[]) {
  return execFileSync("git", ["-c", "protocol.file.allow=always", ...args], { cwd, stdio: "pipe" });
}

describe("createRepoManager", () => {
  it("lists a workspace repository's submodules, nested under it", async () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "repo-manager-")));
    const make = (name: string) => {
      const path = join(dir, name).replace(/\\/g, "/");
      execFileSync("git", ["init", "-q", path]);
      git(
        path,
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@t",
        "commit",
        "-q",
        "--allow-empty",
        "-m",
        "init"
      );
      return path;
    };
    const lib = make("lib");
    const app = make("app");
    git(app, "submodule", "add", "-q", lib, "vendor/lib");

    let stored = {};
    const manager = createRepoManager(
      { getRepos: () => stored, saveRepos: (repos: object) => (stored = repos) } as never,
      { setNumRepos: () => {} } as never,
      { gitPath: () => "git" } as never
    );
    const published = new Promise<Record<string, { depth?: number }>>((resolve) => {
      manager.onDidChangeRepos((repos) => {
        if (Object.keys(repos).length > 1) {
          resolve(repos);
        }
      });
    });
    manager.setRepos([app]);
    manager.sendRepos();

    const repos = await published;
    expect(Object.keys(repos)).toEqual([app, `${app}/vendor/lib`]);
    expect(repos[`${app}/vendor/lib`].depth).toBe(1);
  });
});
