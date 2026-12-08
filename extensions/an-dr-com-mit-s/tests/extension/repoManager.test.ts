import { describe, expect, it } from "vitest";

import { nestRepos } from "@/repoManager";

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
