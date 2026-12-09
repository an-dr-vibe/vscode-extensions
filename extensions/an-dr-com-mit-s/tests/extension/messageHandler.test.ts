import type { RepoInProgressState } from "@an-dr/commits-core-protocol/git";
import type { RequestMessage, ResponseMessage } from "@an-dr/commits-core-protocol/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { registerMessageHandlers } from "@/extension/messageHandler";

const utilityMocks = vi.hoisted(() => ({
  archive: vi.fn(),
  getRelativeTimeDiff: vi.fn(),
  openExtensionSettings: vi.fn(),
  openExternalUrl: vi.fn(),
  openFile: vi.fn(),
  viewFileAtRevision: vi.fn(),
  viewScm: vi.fn(),
  viewSubmoduleDiff: vi.fn()
}));

vi.mock("@/utils", () => utilityMocks);

function createHarness() {
  const handlers = new Map<string, (message: RequestMessage) => void | Promise<void>>();
  const post = vi.fn<(message: ResponseMessage) => void>();
  const bridge = {
    onMessage: (command: string, handler: (message: RequestMessage) => void | Promise<void>) => {
      handlers.set(command, handler);
    },
    post
  };
  const gitStatusMonitor = { selectRepo: vi.fn() };
  const raw = vi.fn(async () => "");
  const show = vi.fn(async () => "");
  const gitClient = { setRepo: vi.fn(), getInstance: () => ({ raw, show }) };
  const getRepoInProgress = vi.fn<() => Promise<RepoInProgressState>>(async () => ({
    type: "rebase" as const,
    subject: null,
    rebaseProgress: null,
    rebaseContext: null,
    workingTreeStatus: null
  }));
  const repoFileWatcher = { start: vi.fn() };
  const runRemoteOperation = vi.fn(async (): Promise<string | null> => null);
  const runInProgressOperation = vi.fn(async () => {});
  registerMessageHandlers(bridge as never, {
    config: { gitPath: () => "git-custom" } as never,
    gitClient: gitClient as never,
    dataSource: { getRepoInProgress } as never,
    gitStatusMonitor: gitStatusMonitor as never,
    repoManager: {} as never,
    extensionState: {} as never,
    avatarManager: {} as never,
    repoFileWatcher: repoFileWatcher as never,
    runRemoteOperation,
    credentialGit: () => gitClient.getInstance() as never,
    runInProgressOperation
  });
  return {
    getRepoInProgress,
    gitStatusMonitor,
    handlers,
    post,
    raw,
    show,
    runInProgressOperation,
    runRemoteOperation
  };
}

describe("registerMessageHandlers full diff content", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("answers with the diff and both endpoints under the same command", async () => {
    const { handlers, post, raw, show } = createHarness();
    raw.mockResolvedValue("@@ -1,1 +1,1 @@\n-a\n+b\n");
    show.mockResolvedValueOnce("a\n").mockResolvedValueOnce("b\n");

    await handlers.get("fullDiffContent")!({
      command: "fullDiffContent",
      repo: "/repo",
      fromHash: "abc",
      toHash: "abc",
      oldFilePath: "f.txt",
      newFilePath: "f.txt",
      type: "M"
    });

    expect(show).toHaveBeenCalledWith(["abc^:f.txt"]);
    expect(show).toHaveBeenCalledWith(["abc:f.txt"]);
    expect(post).toHaveBeenCalledWith({
      command: "fullDiffContent",
      diff: "@@ -1,1 +1,1 @@\n-a\n+b\n",
      oldContent: "a\n",
      newContent: "b\n",
      oldExists: true,
      newExists: true
    });
  });
});

describe("registerMessageHandlers utility actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("routes external URLs through the extension utility and posts the result", async () => {
    utilityMocks.openExternalUrl.mockResolvedValue("blocked");
    const { handlers, post } = createHarness();

    await handlers.get("openExternalUrl")!({
      command: "openExternalUrl",
      url: "https://example.test",
      type: "documentation"
    });

    expect(utilityMocks.openExternalUrl).toHaveBeenCalledWith(
      "https://example.test",
      "documentation"
    );
    expect(post).toHaveBeenCalledWith({
      command: "openExternalUrl",
      error: "blocked"
    });
  });

  it("formats relative time through the same live message surface", async () => {
    utilityMocks.getRelativeTimeDiff.mockReturnValue("3 minutes ago");
    const { handlers, post } = createHarness();

    await handlers.get("getRelativeTimeDiff")!({
      command: "getRelativeTimeDiff",
      unixTimestamp: 1_000
    });

    expect(utilityMocks.getRelativeTimeDiff).toHaveBeenCalledWith(1_000);
    expect(post).toHaveBeenCalledWith({
      command: "getRelativeTimeDiff",
      value: "3 minutes ago"
    });
  });

  it("publishes repository selection to the status monitor", async () => {
    const { gitStatusMonitor, handlers } = createHarness();

    await handlers.get("selectRepo")!({
      command: "selectRepo",
      repo: "C:/repo"
    });

    expect(gitStatusMonitor.selectRepo).toHaveBeenCalledWith("C:/repo");
  });
  it.each(["fetch", "pull", "push"])("runs the %s toolbar operation", async (operation) => {
    const { handlers, runRemoteOperation } = createHarness();

    await handlers.get("remoteOperation")!({ command: "remoteOperation", operation } as never);

    expect(runRemoteOperation).toHaveBeenCalledWith(operation);
  });

  it("ignores an operation it has no handler for", async () => {
    // The name selects a handler to invoke, and the type is erased over the
    // message port, so an unknown value must not reach the command table.
    const { handlers, runRemoteOperation } = createHarness();

    await handlers.get("remoteOperation")!({
      command: "remoteOperation",
      operation: "reset --hard"
    } as never);

    expect(runRemoteOperation).not.toHaveBeenCalled();
  });

  it("runs an in-progress action only against the reported operation", async () => {
    const { handlers, post, runInProgressOperation } = createHarness();
    await handlers.get("selectRepo")!({ command: "selectRepo", repo: "C:/repo" });

    await handlers.get("inProgressAction")!({
      command: "inProgressAction",
      operationType: "rebase",
      action: "continue"
    });

    expect(runInProgressOperation).toHaveBeenCalledWith("C:/repo", "rebase", "continue");
    expect(post).toHaveBeenCalledWith({ command: "inProgressAction", status: null });
  });

  it("rejects an action from a stale banner", async () => {
    const { getRepoInProgress, handlers, post, runInProgressOperation } = createHarness();
    getRepoInProgress.mockResolvedValue({
      type: "merge",
      subject: null,
      rebaseProgress: null,
      rebaseContext: null,
      workingTreeStatus: null
    });
    await handlers.get("selectRepo")!({ command: "selectRepo", repo: "C:/repo" });

    await handlers.get("inProgressAction")!({
      command: "inProgressAction",
      operationType: "rebase",
      action: "abort"
    });

    expect(runInProgressOperation).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith({
      command: "inProgressAction",
      status: expect.stringContaining("changed")
    });
  });

  it("rejects an unknown in-progress action at the message boundary", async () => {
    const { handlers, post, runInProgressOperation } = createHarness();
    await handlers.get("selectRepo")!({ command: "selectRepo", repo: "C:/repo" });

    await handlers.get("inProgressAction")!({
      command: "inProgressAction",
      operationType: "rebase",
      action: "exec=calc"
    } as never);

    expect(runInProgressOperation).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith({
      command: "inProgressAction",
      status: expect.stringContaining("Unsupported")
    });
  });
});
