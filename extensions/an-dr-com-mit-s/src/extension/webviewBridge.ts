import { RequestMessage, ResponseMessage } from "@an-dr/commits-core-protocol/types";
import * as vscode from "vscode";

import { RepoFileWatcher } from "@/repoFileWatcher";

/**
 * Connects a webview to its handlers. The surface's own file watcher is muted
 * while a handler runs, so its own Git calls do not echo back as a refresh;
 * `onHandled` hears every finished command, for telling the other surfaces.
 */
export function webviewBridgeFactory(
  webview: vscode.Webview,
  repoFileWatcher: RepoFileWatcher,
  onHandled: (command: RequestMessage["command"]) => void = () => {}
) {
  const handlers = new Map<string, (msg: RequestMessage) => void | Promise<void>>();

  webview.onDidReceiveMessage(async (msg: RequestMessage) => {
    const handler = handlers.get(msg.command);
    if (!handler) {
      return;
    }
    repoFileWatcher.mute();
    try {
      await handler(msg);
    } finally {
      repoFileWatcher.unmute();
    }
    onHandled(msg.command);
  });

  return {
    post: (msg: ResponseMessage) => webview.postMessage(msg),
    onMessage: <T extends RequestMessage["command"]>(
      command: T,
      handler: (msg: Extract<RequestMessage, { command: T }>) => void | Promise<void>
    ) => {
      handlers.set(command, handler as (msg: RequestMessage) => void | Promise<void>);
    }
  };
}

export type WebviewBridge = ReturnType<typeof webviewBridgeFactory>;
