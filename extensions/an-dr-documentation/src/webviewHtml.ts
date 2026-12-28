import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { WEBVIEW_SCRIPT } from './webviewScript';
import { WEBVIEW_STYLES } from './webviewStyles';

export function buildWebviewHtml(webview: vscode.Webview, mermaidScriptUri?: string): string {
    const nonce = crypto.randomBytes(16).toString('hex');
    const cspSource = webview.cspSource;
    const mermaidTag = mermaidScriptUri
        ? `<script nonce="${nonce}" src="${mermaidScriptUri}"></script>\n`
        : '';

    return `<!DOCTYPE html>
<html lang="en" data-theme="vscode">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource} https: http: data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<title>Documentation</title>
<style>
${WEBVIEW_STYLES}
</style>
</head>
<body>
<div class="app-shell">
  <header class="topbar">
    <div class="topbar-left">
      <button type="button" class="btn btn-ghost" id="toggleNavBtn" title="Toggle pages sidebar">☰ Pages</button>
      <div class="nav-history-group" role="group" aria-label="Page history">
        <button type="button" class="btn btn-ghost btn-icon" id="navBackBtn" title="Back (Alt+Left)" aria-label="Back" disabled>←</button>
        <button type="button" class="btn btn-ghost btn-icon" id="navForwardBtn" title="Forward (Alt+Right)" aria-label="Forward" disabled>→</button>
      </div>
      <div class="breadcrumbs" id="breadcrumbs"></div>
    </div>
    <div class="topbar-right">
      <select id="themeSelect" class="theme-select" title="Documentation reading theme">
        <option value="vscode">Theme: VS Code</option>
        <option value="light">Theme: Light</option>
        <option value="dark">Theme: Dark</option>
        <option value="sepia">Theme: Sepia</option>
      </select>
      <button type="button" class="btn" id="editSourceBtn" title="Open this document in VS Code editor">Edit in Editor</button>
      <button type="button" class="btn" id="toggleRightBtn" title="Show or hide comments sidebar" aria-pressed="true">
        Comments <span class="badge" id="pageCommentsBadge" style="display:none;">0</span>
      </button>
    </div>
  </header>

  <div class="layout">
    <aside class="nav-sidebar" id="navSidebar">
      <div class="nav-header">
        <div class="nav-workspace-name" id="workspaceName">Documentation</div>
        <input type="search" id="navSearch" class="nav-search" placeholder="Filter pages..." />
      </div>
      <div class="nav-tree" id="navTree"></div>
    </aside>

    <main class="doc-main" id="docMain">
      <div class="doc-container" id="docContainer">
        <div class="empty-state">
          <h2>Loading documentation...</h2>
        </div>
      </div>
    </main>

    <aside class="right-panel" id="rightPanel" aria-label="Comments sidebar">
      <div class="comments-sidebar-header">
        <span class="comments-sidebar-title" id="commentsHeaderTitle">Comments</span>
        <div class="comments-sidebar-controls">
          <label class="resolved-toggle-label">
            <input type="checkbox" id="showResolvedToggle" checked /> Resolved
          </label>
          <button type="button" class="btn btn-sm btn-ghost" id="hideCommentsBtn" title="Hide comments sidebar" aria-label="Hide comments sidebar">✕</button>
        </div>
      </div>
      <div class="comments-pane">
        <div class="comments-list" id="commentsList"></div>
        <div class="comments-footer">
          <button type="button" class="btn btn-sm btn-ghost" id="openMdExportBtn" title="Open human-readable Markdown export">comments-export.md</button>
          <button type="button" class="btn btn-sm btn-ghost" id="openJsonExportBtn" title="Open AI-readable JSON file">comments.json</button>
        </div>
      </div>
      <details class="panel-section toc-details" open>
        <summary class="panel-section-title"><span>On This Page</span></summary>
        <ul class="toc-list" id="tocList"></ul>
      </details>
    </aside>
  </div>
</div>

<button type="button" class="btn btn-primary selection-trigger" id="selectionCommentBtn">💬 Comment on selection</button>

<div class="composer-backdrop" id="composerBackdrop">
  <div class="composer-dialog" role="dialog" aria-modal="true">
    <h3 class="composer-title" id="composerTitle">Add Comment</h3>
    <div class="composer-quote" id="composerQuote"></div>
    <textarea id="composerTextarea" class="composer-textarea" placeholder="Write your comment... (Ctrl+Enter to save)"></textarea>
    <div class="composer-actions">
      <button type="button" class="btn" id="composerCancelBtn">Cancel</button>
      <button type="button" class="btn btn-primary" id="composerSaveBtn">Save Comment</button>
    </div>
  </div>
</div>

${mermaidTag}<script nonce="${nonce}">
${WEBVIEW_SCRIPT}
</script>
</body>
</html>`;
}