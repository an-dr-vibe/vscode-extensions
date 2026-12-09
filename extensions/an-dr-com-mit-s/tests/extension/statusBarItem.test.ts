import { beforeEach, describe, expect, it, vi } from "vitest";

interface FakeItem {
  command: string | undefined;
  name: string;
  text: string;
  tooltip: string;
  hide: () => void;
  show: () => void;
}

const mock = vi.hoisted(() => {
  const items: FakeItem[] = [];
  return {
    items,
    createStatusBarItem: vi.fn(() => {
      const item: FakeItem = {
        command: "",
        name: "",
        text: "",
        tooltip: "",
        hide: vi.fn(),
        show: vi.fn()
      };
      items.push(item);
      return item;
    })
  };
});

vi.mock("vscode", () => ({
  StatusBarAlignment: { Left: 1 },
  l10n: {
    t: (message: string, ...args: unknown[]) =>
      message.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i)]))
  },
  window: { createStatusBarItem: mock.createStatusBarItem }
}));

import type { RepoStatus } from "@/gitStatusMonitor";
import { STATUS_BAR_COMMANDS, StatusBarItem } from "@/statusBarItem";

/** Builds the items with a given indicator style and icon-only mode. */
function makeBar(dirtyIndicator = "+N -M", iconOnly = false) {
  const config = {
    showStatusBarItem: () => true,
    statusBarIconOnly: () => iconOnly,
    statusBarDirtyIndicator: () => dirtyIndicator
  };
  const bar = new StatusBarItem({ subscriptions: [] } as never, config as never);
  const [repo, branch, sync] = mock.items;
  return { bar, repo, branch, sync };
}

function status(overrides: Partial<RepoStatus> = {}): RepoStatus {
  return {
    repo: "/work/project",
    branchName: "main",
    headHash: "0d6ff8ade40ff4ef3cac1600310c683e25062d6d",
    counts: { modified: 0, deleted: 0 },
    sync: null,
    ...overrides
  };
}

describe("StatusBarItem", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.items.length = 0;
  });

  it("shows the repository and the branch with split dirty counts", () => {
    const { bar, repo, branch } = makeBar();
    bar.setNumRepos(1);
    bar.setRepoStatus(
      status({ branchName: "feature/status", counts: { modified: 2, deleted: 1 } })
    );

    expect(repo.text).toBe("$(repo) project");
    expect(repo.command).toBe(STATUS_BAR_COMMANDS.selectRepository);
    expect(branch.text).toBe("$(git-branch) feature/status +2 -1");
    expect(branch.command).toBe(STATUS_BAR_COMMANDS.checkout);
    expect(branch.show).toHaveBeenCalled();
  });

  it("labels a detached HEAD with its short commit", () => {
    const { bar, branch, sync } = makeBar();
    bar.setNumRepos(1);
    bar.setRepoStatus(status({ branchName: null, sync: { ahead: 1, behind: 0 } }));

    expect(branch.text).toBe("$(git-commit) 0d6ff8ad");
    expect(sync.hide).toHaveBeenCalled();
  });

  it("shows ahead/behind on the sync item and hides it without an upstream", () => {
    const { bar, sync } = makeBar();
    bar.setNumRepos(1);
    bar.setRepoStatus(status({ sync: { ahead: 2, behind: 1 } }));
    expect(sync.text).toBe("$(sync) 1$(arrow-down) 2$(arrow-up)");
    expect(sync.command).toBe(STATUS_BAR_COMMANDS.sync);

    bar.setRepoStatus(status({ sync: { ahead: 0, behind: 0 } }));
    expect(sync.text).toBe("$(sync)");

    bar.setRepoStatus(status({ sync: null }));
    expect(sync.hide).toHaveBeenCalled();
  });

  it("keeps dirty counts but hides names in icon-only mode", () => {
    const { bar, repo, branch } = makeBar("+N -M", true);
    bar.setNumRepos(1);
    bar.setRepoStatus(status({ counts: { modified: 2, deleted: 1 } }));

    expect(repo.text).toBe("$(repo)");
    expect(branch.text).toBe("$(git-branch) +2 -1");
  });

  it("collapses the counts to one asterisk in * mode", () => {
    const { bar, branch } = makeBar("*");
    bar.setNumRepos(1);
    bar.setRepoStatus(status({ counts: { modified: 2, deleted: 1 } }));
    expect(branch.text).toBe("$(git-branch) main *");

    bar.setRepoStatus(status());
    expect(branch.text).toBe("$(git-branch) main");
  });

  it("omits the indicator entirely in none mode, even when dirty", () => {
    const { bar, branch } = makeBar("none");
    bar.setNumRepos(1);
    bar.setRepoStatus(status({ counts: { modified: 5, deleted: 3 } }));

    expect(branch.text).toBe("$(git-branch) main");
  });

  it("omits a zero count rather than printing +0", () => {
    const { bar, branch } = makeBar();
    bar.setNumRepos(1);
    bar.setRepoStatus(status({ counts: { modified: 0, deleted: 2 } }));

    expect(branch.text).toBe("$(git-branch) main -2");
  });

  it("shows only the watching item while no repository is found", () => {
    const { bar, repo, branch, sync } = makeBar();
    bar.setNumRepos(0);

    expect(branch.text).toBe("$(eye) an-dr: Commits (MIT)");
    expect(repo.hide).toHaveBeenCalled();
    expect(sync.hide).toHaveBeenCalled();
  });
});
