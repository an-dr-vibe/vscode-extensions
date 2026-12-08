import { findGitRepos } from "@an-dr/commits-core/backend/queries/repoSearch";
import { getGitVersion } from "@an-dr/commits-core/backend/utils/git";
import * as vscode from "vscode";

import { initExtension } from "@/extension/initExtension";
import { watchForRepos } from "@/extension/watchForRepos";
import { logger } from "@/host/logger";
import { config, vscodeConfigPort } from "@/host/vscodeConfigPort";
import { vscodeWorkspacePort } from "@/host/vscodeHostPorts";
import { StatusBarItem } from "@/statusBarItem";

export async function activate(ctx: vscode.ExtensionContext) {
  logger.init(ctx);
  logger.setLevel(config.logLevel());
  ctx.subscriptions.push(
    vscodeConfigPort.onDidChange((event) => {
      if (config.affectsLogLevel(event)) {
        logger.setLevel(config.logLevel());
      }
    })
  );
  logger.log("Starting an-dr: Commits (MIT) ...");

  const gitPath = config.gitPath();
  const gitVersion = await getGitVersion(gitPath);
  if (gitVersion) {
    logger.log(`Using git (version: ${gitVersion})`);
  } else {
    logger.log("Failed to detect git version");
  }

  const statusBarItem = new StatusBarItem(ctx, config);
  statusBarItem.refresh();

  const paths = vscodeWorkspacePort.getRootPaths();
  logger.log(`Searching workspace for new repos (${paths.length} folder(s)) ...`);
  const repoDirs = await findGitRepos(paths, gitPath, config.maxDepthOfRepoSearch());

  if (repoDirs.length > 0) {
    logger.log(`Found ${repoDirs.length} repo(s)`);
    initExtension(ctx, repoDirs, statusBarItem);
    logger.log("Started an-dr: Commits (MIT) - Ready to use!");
    return;
  }

  logger.log("No repos found");
  logger.log("Watching for new repos ...");
  ctx.subscriptions.push(watchForRepos(ctx, initExtension, statusBarItem));
}

export function deactivate() {}
