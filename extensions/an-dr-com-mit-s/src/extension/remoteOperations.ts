import { SimpleGit, simpleGit } from "simple-git";
import * as vscode from "vscode";

import { GitStatusMonitor } from "@/gitStatusMonitor";
import { showErrorMessage } from "@/utils";

/** The remote operations exposed as public commands. */
export type RemoteOperation = "fetch" | "pull" | "push";

/** Supplies the askpass environment for the current session, if any. */
export type AskpassEnvironment = () => Readonly<Record<string, string>>;

/** Runs one remote operation, resolving to an error message or null. */
export type RunRemoteOperation = (
  operation: RemoteOperation,
  repo: string,
  env: Readonly<Record<string, string>>
) => Promise<string | null>;

/**
 * Editor and pager variables are deliberately not inherited. Git needs no
 * editor and never pages without a terminal, and simple-git guards
 * environments carrying them. Dropping them is safer than opening that guard.
 */
const EXCLUDED_ENV_KEYS = new Set(["EDITOR", "GIT_EDITOR", "VISUAL", "PAGER", "GIT_PAGER"]);

/**
 * The child environment: the host's, minus editors, plus askpass, with
 * optional locks off like every other Git call (see gitEnvironment).
 */
function buildChildEnvironment(env: Readonly<Record<string, string>>) {
  const childEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !EXCLUDED_ENV_KEYS.has(key)) {
      childEnv[key] = value;
    }
  }
  return { ...childEnv, GIT_OPTIONAL_LOCKS: "0", ...env };
}

/**
 * Runs a remote operation with the askpass environment applied, so an
 * authenticated remote prompts instead of blocking on a terminal the
 * extension host does not have.
 *
 * simple-git blocks `GIT_ASKPASS` by default, since an attacker-controlled
 * value would let a repository run arbitrary programs. `allowUnsafeAskPass`
 * is its supported escape hatch, and it is enabled only on this dedicated
 * instance — every other Git call in the extension keeps the guard. The value
 * we set is always our own helper inside the extension directory, never
 * anything a repository can influence.
 *
 * The other flags let through Git configuration the editor itself was started
 * with: the `GIT_CONFIG_COUNT` family and the settings it carries, such as
 * `core.fsmonitor`, plus `GIT_CONFIG_SYSTEM` and `GIT_TEMPLATE_DIR`. Git
 * wrappers launch the editor with these set, and without the flags every
 * remote operation fails. They come from the editor's own process, never from
 * a repository, and dropping them would silently change how Git behaves.
 */
export function createCredentialGit(gitPath: () => string) {
  return (repo: string, env: Readonly<Record<string, string>>): SimpleGit =>
    simpleGit({
      baseDir: repo,
      binary: gitPath(),
      trimmed: false,
      unsafe: {
        allowUnsafeAskPass: true,
        allowUnsafeConfigEnvCount: true,
        allowUnsafeConfigPaths: true,
        allowUnsafeFsMonitor: true,
        allowUnsafeTemplateDir: true
      }
    }).env(buildChildEnvironment(env));
}

/** Runs fetch, pull, or push through a credential-carrying Git instance. */
export function runRemoteOperationWithGit(gitPath: () => string): RunRemoteOperation {
  const credentialGit = createCredentialGit(gitPath);
  return async (operation, repo, env) => {
    try {
      await credentialGit(repo, env).raw([operation]);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
}

/**
 * Creates the fetch, pull, and push command handlers.
 *
 * Every failure surfaces as a message; none is swallowed. The selected
 * repository's status is refreshed afterwards so the status bar reflects what
 * the operation changed.
 */
export function createRemoteCommands(
  statusMonitor: GitStatusMonitor,
  askpassEnv: AskpassEnvironment,
  run: RunRemoteOperation
) {
  /** Runs the operation and answers with Git's failure text, or null. */
  async function runQuietly(operation: RemoteOperation): Promise<string | null> {
    const repo = statusMonitor.getStatus().repo;
    if (repo === null) {
      return vscode.l10n.t("Select a Git repository before running {0}.", operation);
    }
    const error = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.SourceControl, title: operation },
      () => run(operation, repo, askpassEnv())
    );
    statusMonitor.refreshStatus();
    return error;
  }

  /** The palette and status bar path: failures surface as a notification. */
  async function execute(operation: RemoteOperation) {
    const error = await runQuietly(operation);
    if (error !== null) {
      await showErrorMessage(vscode.l10n.t("Git {0} failed: {1}", operation, error));
    }
  }

  return {
    fetch: () => execute("fetch"),
    pull: () => execute("pull"),
    push: () => execute("push"),
    /** The webview path: the view reports the failure itself. */
    runQuietly
  };
}
