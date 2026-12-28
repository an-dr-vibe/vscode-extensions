export const WEBVIEW_STYLES = `  :root,
  html[data-theme="vscode"] {
    --doc-bg: var(--vscode-editor-background, #1e1e1e);
    --doc-surface: var(--vscode-sideBar-background, #252526);
    --doc-surface-alt: var(--vscode-editorWidget-background, #2d2d30);
    --doc-border: var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
    --doc-text: var(--vscode-editor-foreground, #d4d4d4);
    --doc-muted: var(--vscode-descriptionForeground, #9a9a9a);
    --doc-accent: var(--vscode-textLink-foreground, #3794ff);
    --doc-accent-hover: var(--vscode-textLink-activeForeground, #58a6ff);
    --doc-code-bg: var(--vscode-textCodeBlock-background, rgba(128, 128, 128, 0.16));
    --doc-highlight: rgba(255, 196, 0, 0.36);
    --doc-highlight-active: rgba(255, 196, 0, 0.65);
    --doc-highlight-border: #eab308;
    --doc-btn-bg: var(--vscode-button-secondaryBackground, rgba(128, 128, 128, 0.2));
    --doc-btn-fg: var(--vscode-button-secondaryForeground, var(--doc-text));
    --doc-btn-primary-bg: var(--vscode-button-background, #0e639c);
    --doc-btn-primary-fg: var(--vscode-button-foreground, #ffffff);
    --doc-danger: var(--vscode-errorForeground, #f14c4c);
    --doc-success: var(--vscode-testing-iconPassed, #3fb950);
    --hljs-keyword: #c586c0;
    --hljs-string: #ce9178;
    --hljs-number: #b5cea8;
    --hljs-comment: #6a9955;
    --hljs-title: #dcdcaa;
    --hljs-type: #4ec9b0;
    --hljs-attr: #9cdcfe;
    --hljs-meta: #569cd6;
    --hljs-addition: #3fb950;
    --hljs-deletion: #f85149;
  }

  html[data-theme="vscode"] body.vscode-light {
    --hljs-keyword: #af00db;
    --hljs-string: #a31515;
    --hljs-number: #098658;
    --hljs-comment: #008000;
    --hljs-title: #795e26;
    --hljs-type: #267f99;
    --hljs-attr: #001080;
    --hljs-meta: #0000ff;
    --hljs-addition: #16a34a;
    --hljs-deletion: #dc2626;
  }

  html[data-theme="light"] {
    --doc-bg: #ffffff;
    --doc-surface: #f8fafc;
    --doc-surface-alt: #f1f5f9;
    --doc-border: #e2e8f0;
    --doc-text: #0f172a;
    --doc-muted: #64748b;
    --doc-accent: #2563eb;
    --doc-accent-hover: #1d4ed8;
    --doc-code-bg: #f1f5f9;
    --doc-highlight: rgba(250, 204, 21, 0.32);
    --doc-highlight-active: rgba(250, 204, 21, 0.65);
    --doc-highlight-border: #ca8a04;
    --doc-btn-bg: #e2e8f0;
    --doc-btn-fg: #0f172a;
    --doc-btn-primary-bg: #2563eb;
    --doc-btn-primary-fg: #ffffff;
    --doc-danger: #dc2626;
    --doc-success: #16a34a;
    --hljs-keyword: #cf222e;
    --hljs-string: #0a3069;
    --hljs-number: #0550ae;
    --hljs-comment: #6e7781;
    --hljs-title: #8250df;
    --hljs-type: #953800;
    --hljs-attr: #0550ae;
    --hljs-meta: #116329;
    --hljs-addition: #116329;
    --hljs-deletion: #82071e;
  }

  html[data-theme="dark"] {
    --doc-bg: #0d1117;
    --doc-surface: #161b22;
    --doc-surface-alt: #1f2630;
    --doc-border: #30363d;
    --doc-text: #e6edf3;
    --doc-muted: #8b949e;
    --doc-accent: #58a6ff;
    --doc-accent-hover: #79c0ff;
    --doc-code-bg: #161b22;
    --doc-highlight: rgba(210, 153, 34, 0.30);
    --doc-highlight-active: rgba(210, 153, 34, 0.58);
    --doc-highlight-border: #d29922;
    --doc-btn-bg: #21262d;
    --doc-btn-fg: #e6edf3;
    --doc-btn-primary-bg: #238636;
    --doc-btn-primary-fg: #ffffff;
    --doc-danger: #f85149;
    --doc-success: #3fb950;
    --hljs-keyword: #ff7b72;
    --hljs-string: #a5d6ff;
    --hljs-number: #79c0ff;
    --hljs-comment: #8b949e;
    --hljs-title: #d2a8ff;
    --hljs-type: #ffa657;
    --hljs-attr: #79c0ff;
    --hljs-meta: #7ee787;
    --hljs-addition: #aff5b4;
    --hljs-deletion: #ffdcd7;
  }

  html[data-theme="sepia"] {
    --doc-bg: #fbf5e9;
    --doc-surface: #f4ead5;
    --doc-surface-alt: #ecdfc5;
    --doc-border: #dccbb0;
    --doc-text: #3b2f21;
    --doc-muted: #786651;
    --doc-accent: #9a4b1f;
    --doc-accent-hover: #7c3812;
    --doc-code-bg: #efe3cb;
    --doc-highlight: rgba(217, 155, 38, 0.28);
    --doc-highlight-active: rgba(217, 155, 38, 0.55);
    --doc-highlight-border: #b45309;
    --doc-btn-bg: #e7d8bc;
    --doc-btn-fg: #3b2f21;
    --doc-btn-primary-bg: #9a4b1f;
    --doc-btn-primary-fg: #fffaf0;
    --doc-danger: #b91c1c;
    --doc-success: #15803d;
    --hljs-keyword: #9a3412;
    --hljs-string: #166534;
    --hljs-number: #1d4ed8;
    --hljs-comment: #8a7964;
    --hljs-title: #7e22ce;
    --hljs-type: #b45309;
    --hljs-attr: #0f766e;
    --hljs-meta: #4338ca;
    --hljs-addition: #15803d;
    --hljs-deletion: #b91c1c;
  }

  * {
    box-sizing: border-box;
  }

  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    background: var(--doc-bg);
    color: var(--doc-text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    font-size: 15px;
    line-height: 1.65;
    overflow: hidden;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
  }

  /* Top Header */
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 16px;
    background: var(--doc-surface);
    border-bottom: 1px solid var(--doc-border);
    flex-shrink: 0;
    min-height: 46px;
  }

  .topbar-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
  }

  .topbar-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .breadcrumbs {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--doc-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .breadcrumbs .crumb-file {
    color: var(--doc-text);
    font-weight: 600;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
  }

  .breadcrumbs .crumb-sep {
    opacity: 0.5;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 1px solid var(--doc-border);
    background: var(--doc-btn-bg);
    color: var(--doc-btn-fg);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    line-height: 1.2;
    transition: opacity 0.12s ease, border-color 0.12s ease;
  }

  .btn:hover {
    opacity: 0.9;
    border-color: var(--doc-accent);
  }

  .btn-primary {
    background: var(--doc-btn-primary-bg);
    color: var(--doc-btn-primary-fg);
    border-color: transparent;
  }

  .btn-ghost {
    background: transparent;
    border-color: transparent;
  }

  .btn-ghost:hover {
    background: var(--doc-surface-alt);
    border-color: var(--doc-border);
  }

  .btn-sm {
    padding: 3px 7px;
    font-size: 11.5px;
  }

  .btn:disabled {
    opacity: 0.35;
    cursor: default;
    pointer-events: none;
  }

  .btn-icon {
    padding: 4px 8px;
    font-size: 14px;
    line-height: 1;
  }

  .btn-active {
    border-color: var(--doc-accent);
    color: var(--doc-accent);
  }

  .nav-history-group {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding-right: 6px;
    border-right: 1px solid var(--doc-border);
  }

  .comments-sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--doc-border);
  }

  .comments-sidebar-title {
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--doc-muted);
  }

  .comments-sidebar-controls {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .resolved-toggle-label {
    font-size: 11.5px;
    color: var(--doc-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }

  .toc-details {
    border-top: 1px solid var(--doc-border);
    border-bottom: none;
  }

  .toc-details summary {
    cursor: pointer;
    list-style: none;
    user-select: none;
  }

  .toc-details summary::-webkit-details-marker {
    display: none;
  }

  .theme-select {
    background: var(--doc-surface-alt);
    color: var(--doc-text);
    border: 1px solid var(--doc-border);
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 12.5px;
    cursor: pointer;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: var(--doc-accent);
    color: #ffffff;
  }

  /* Main 3-column body */
  .layout {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  /* Left Navigation Sidebar */
  .nav-sidebar {
    width: 260px;
    flex-shrink: 0;
    background: var(--doc-surface);
    border-right: 1px solid var(--doc-border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .nav-sidebar.collapsed {
    display: none;
  }

  .nav-header {
    padding: 10px 12px;
    border-bottom: 1px solid var(--doc-border);
  }

  .nav-workspace-name {
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--doc-muted);
    margin-bottom: 8px;
  }

  .nav-search {
    width: 100%;
    padding: 6px 9px;
    border-radius: 6px;
    border: 1px solid var(--doc-border);
    background: var(--doc-bg);
    color: var(--doc-text);
    font-size: 12.5px;
    outline: none;
  }

  .nav-search:focus {
    border-color: var(--doc-accent);
  }

  .nav-tree {
    flex: 1;
    overflow-y: auto;
    padding: 8px 6px 24px;
  }

  .nav-folder-header {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 5px 8px;
    font-size: 12px;
    font-weight: 700;
    color: var(--doc-muted);
    cursor: pointer;
    border-radius: 5px;
    user-select: none;
  }

  .nav-folder-header:hover {
    background: var(--doc-surface-alt);
    color: var(--doc-text);
  }

  .nav-folder-children {
    padding-left: 12px;
  }

  .nav-folder-children.collapsed {
    display: none;
  }

  .nav-page-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 5px 8px;
    border-radius: 6px;
    cursor: pointer;
    text-decoration: none;
    color: var(--doc-text);
    font-size: 13px;
    margin: 1px 0;
  }

  .nav-page-item:hover {
    background: var(--doc-surface-alt);
  }

  .nav-page-item.active {
    background: var(--doc-surface-alt);
    color: var(--doc-accent);
    font-weight: 600;
    box-shadow: inset 3px 0 0 var(--doc-accent);
  }

  .nav-page-labels {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .nav-index-page {
    justify-content: flex-start;
  }

  .nav-chevron-btn {
    border: none;
    background: transparent;
    color: var(--doc-muted);
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
    font-size: 11px;
    line-height: 1;
    flex-shrink: 0;
  }

  .nav-chevron-btn:hover {
    background: var(--doc-border);
    color: var(--doc-text);
  }

  .nav-chevron-spacer {
    width: 14px;
    flex-shrink: 0;
  }

  .nav-page-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-page-source {
    font-size: 11px;
    color: var(--doc-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-comment-pill {
    font-size: 10.5px;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--doc-highlight);
    border: 1px solid var(--doc-highlight-border);
    color: var(--doc-text);
    flex-shrink: 0;
  }

  /* Main Reading Area */
  .doc-main {
    flex: 1;
    overflow-y: auto;
    position: relative;
    padding: 28px 36px 80px;
    scroll-behavior: smooth;
  }

  .doc-container {
    max-width: 820px;
    margin: 0 auto;
  }

  .doc-source-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 12px;
    margin-bottom: 20px;
    border-radius: 6px;
    background: var(--doc-surface);
    border: 1px solid var(--doc-border);
    font-size: 12px;
    color: var(--doc-muted);
  }

  .doc-source-path {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    color: var(--doc-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Article Typography */
  .doc-article h1,
  .doc-article h2,
  .doc-article h3,
  .doc-article h4 {
    margin-top: 1.6em;
    margin-bottom: 0.6em;
    line-height: 1.3;
    font-weight: 700;
    scroll-margin-top: 20px;
  }

  .doc-article h1 {
    font-size: 2rem;
    margin-top: 0;
    padding-bottom: 0.35em;
    border-bottom: 1px solid var(--doc-border);
  }

  .doc-article h2 {
    font-size: 1.45rem;
    padding-bottom: 0.25em;
    border-bottom: 1px solid var(--doc-border);
  }

  .doc-article h3 {
    font-size: 1.18rem;
  }

  .doc-article p {
    margin: 0 0 1em;
  }

  .doc-article a {
    color: var(--doc-accent);
    text-decoration: none;
  }

  .doc-article a:hover {
    color: var(--doc-accent-hover);
    text-decoration: underline;
  }

  .doc-article code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.88em;
    background: var(--doc-code-bg);
    padding: 0.15em 0.38em;
    border-radius: 4px;
  }

  .doc-article pre {
    position: relative;
    background: var(--doc-code-bg);
    border: 1px solid var(--doc-border);
    border-radius: 8px;
    padding: 14px 16px;
    overflow-x: auto;
    margin: 1.2em 0;
  }

  .doc-article pre[data-lang]::after {
    content: attr(data-lang);
    position: absolute;
    top: 6px;
    right: 10px;
    font-size: 10.5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--doc-muted);
    opacity: 0.75;
    pointer-events: none;
  }

  .doc-article pre code {
    background: transparent;
    padding: 0;
    font-size: 13px;
    line-height: 1.55;
  }

  .hljs-keyword,
  .hljs-selector-tag,
  .hljs-literal,
  .hljs-operator,
  .hljs-doctag { color: var(--hljs-keyword); }

  .hljs-string,
  .hljs-regexp,
  .hljs-template-variable { color: var(--hljs-string); }

  .hljs-number,
  .hljs-symbol,
  .hljs-bullet { color: var(--hljs-number); }

  .hljs-comment,
  .hljs-quote { color: var(--hljs-comment); font-style: italic; }

  .hljs-title,
  .hljs-section,
  .hljs-function { color: var(--hljs-title); }

  .hljs-type,
  .hljs-built_in,
  .hljs-class .hljs-title { color: var(--hljs-type); }

  .hljs-attr,
  .hljs-attribute,
  .hljs-property,
  .hljs-variable,
  .hljs-params { color: var(--hljs-attr); }

  .hljs-meta,
  .hljs-meta .hljs-keyword { color: var(--hljs-meta); }

  .hljs-addition { color: var(--hljs-addition); }
  .hljs-deletion { color: var(--hljs-deletion); }

  .doc-article blockquote {
    margin: 1.1em 0;
    padding: 10px 16px;
    border-left: 4px solid var(--doc-accent);
    background: var(--doc-surface);
    border-radius: 0 6px 6px 0;
    color: var(--doc-text);
  }

  .doc-article blockquote > :last-child {
    margin-bottom: 0;
  }

  .doc-callout-title {
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin-bottom: 4px;
  }

  .doc-callout-note { border-left-color: #3b82f6; }
  .doc-callout-note .doc-callout-title { color: #3b82f6; }
  .doc-callout-tip { border-left-color: #22c55e; }
  .doc-callout-tip .doc-callout-title { color: #22c55e; }
  .doc-callout-important { border-left-color: #a855f7; }
  .doc-callout-important .doc-callout-title { color: #a855f7; }
  .doc-callout-warning { border-left-color: #eab308; }
  .doc-callout-warning .doc-callout-title { color: #eab308; }
  .doc-callout-caution { border-left-color: #ef4444; }
  .doc-callout-caution .doc-callout-title { color: #ef4444; }

  .doc-article table {
    width: 100%;
    border-collapse: collapse;
    margin: 1.2em 0;
    font-size: 14px;
  }

  .doc-article th,
  .doc-article td {
    border: 1px solid var(--doc-border);
    padding: 8px 12px;
    text-align: left;
  }

  .doc-article th {
    background: var(--doc-surface);
    font-weight: 600;
  }

  .doc-article ul,
  .doc-article ol {
    padding-left: 1.6em;
    margin: 0 0 1em;
  }

  .doc-article li.doc-task-item {
    list-style: none;
    margin-left: -1.3em;
  }

  .doc-article hr {
    border: none;
    border-top: 1px solid var(--doc-border);
    margin: 2em 0;
  }

  /* Images with commenting affordance */
  .doc-image-frame {
    position: relative;
    display: inline-block;
    max-width: 100%;
    margin: 8px 0;
    border-radius: 8px;
    border: 2px solid transparent;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }

  .doc-image-frame img {
    display: block;
    max-width: 100%;
    height: auto;
    border-radius: 6px;
    cursor: pointer;
  }

  .doc-image-frame:hover {
    border-color: var(--doc-accent);
  }

  .doc-image-frame.has-comment {
    border-color: var(--doc-highlight-border);
    box-shadow: 0 0 0 3px var(--doc-highlight);
  }

  .doc-image-frame.active-pulse {
    box-shadow: 0 0 0 5px var(--doc-highlight-active);
  }

  .doc-image-comment-btn {
    position: absolute;
    top: 8px;
    right: 8px;
    opacity: 0;
    padding: 4px 9px;
    border-radius: 6px;
    border: 1px solid var(--doc-border);
    background: var(--doc-surface);
    color: var(--doc-text);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
    transition: opacity 0.12s ease;
  }

  .doc-image-frame:hover .doc-image-comment-btn,
  .doc-image-frame.has-comment .doc-image-comment-btn,
  .doc-mermaid-frame:hover .doc-image-comment-btn,
  .doc-mermaid-frame.has-comment .doc-image-comment-btn {
    opacity: 1;
  }

  /* Mermaid diagrams */
  .doc-mermaid-frame {
    position: relative;
    margin: 1.2em 0;
    padding: 16px;
    border-radius: 8px;
    background: var(--doc-surface);
    border: 1px solid var(--doc-border);
    overflow-x: auto;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }

  .doc-mermaid-frame:hover {
    border-color: var(--doc-accent);
  }

  .doc-mermaid-canvas {
    display: flex;
    justify-content: center;
  }

  .doc-mermaid-canvas svg {
    max-width: 100%;
    height: auto;
  }

  .doc-mermaid-fallback {
    margin: 0;
    width: 100%;
  }

  .doc-mermaid-error {
    margin-top: 8px;
    font-size: 12px;
    color: var(--doc-danger);
  }

  .doc-article div[align="center"] {
    text-align: center;
  }

  .doc-article div[align="center"] img {
    display: inline-block;
    vertical-align: middle;
  }

  .doc-article details {
    margin: 1em 0;
    padding: 8px 12px;
    border: 1px solid var(--doc-border);
    border-radius: 6px;
    background: var(--doc-surface);
  }

  .doc-article details summary {
    cursor: pointer;
    font-weight: 600;
  }

  /* Inline text comment highlights */
  mark.doc-comment-mark {
    background: var(--doc-highlight);
    color: inherit;
    border-bottom: 2px solid var(--doc-highlight-border);
    border-radius: 2px;
    padding: 0 2px;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  mark.doc-comment-mark.resolved {
    background: rgba(128, 128, 128, 0.18);
    border-bottom: 1px dashed var(--doc-muted);
  }

  mark.doc-comment-mark:hover,
  mark.doc-comment-mark.active-pulse {
    background: var(--doc-highlight-active);
  }

  /* Prev / Next Footer */
  .doc-pager {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    margin-top: 44px;
    padding-top: 20px;
    border-top: 1px solid var(--doc-border);
  }

  .pager-card {
    display: flex;
    flex-direction: column;
    padding: 12px 14px;
    border: 1px solid var(--doc-border);
    border-radius: 8px;
    background: var(--doc-surface);
    cursor: pointer;
    text-align: left;
    color: var(--doc-text);
  }

  .pager-card:hover {
    border-color: var(--doc-accent);
  }

  .pager-card.next {
    text-align: right;
    grid-column: 2;
  }

  .pager-label {
    font-size: 11.5px;
    color: var(--doc-muted);
    margin-bottom: 2px;
  }

  .pager-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--doc-accent);
  }

  /* Right Panel (TOC + Comments) */
  .right-panel {
    width: 310px;
    flex-shrink: 0;
    background: var(--doc-surface);
    border-left: 1px solid var(--doc-border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .right-panel.collapsed {
    display: none;
  }

  .panel-section {
    padding: 12px 14px;
    border-bottom: 1px solid var(--doc-border);
  }

  .panel-section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--doc-muted);
    margin-bottom: 8px;
  }

  .toc-list {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 200px;
    overflow-y: auto;
  }

  .toc-item a {
    display: block;
    padding: 3px 0;
    font-size: 12.5px;
    color: var(--doc-muted);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toc-item a:hover {
    color: var(--doc-accent);
  }

  .toc-item.level-3 a { padding-left: 12px; }
  .toc-item.level-4 a { padding-left: 24px; }

  .comments-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .comments-list {
    flex: 1;
    overflow-y: auto;
    padding: 10px 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .comment-card {
    background: var(--doc-bg);
    border: 1px solid var(--doc-border);
    border-radius: 8px;
    padding: 10px 11px;
    font-size: 13px;
    cursor: pointer;
    transition: border-color 0.15s ease;
  }

  .comment-card:hover,
  .comment-card.selected {
    border-color: var(--doc-accent);
  }

  .comment-card.resolved {
    opacity: 0.65;
  }

  .comment-target-quote {
    font-size: 12px;
    color: var(--doc-muted);
    border-left: 3px solid var(--doc-highlight-border);
    padding-left: 8px;
    margin-bottom: 6px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
  }

  .comment-body {
    white-space: pre-wrap;
    word-break: break-word;
    margin-bottom: 8px;
  }

  .comment-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    color: var(--doc-muted);
    margin-bottom: 6px;
  }

  .comment-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .comments-footer {
    padding: 8px 12px;
    border-top: 1px solid var(--doc-border);
    display: flex;
    gap: 6px;
    justify-content: space-between;
    font-size: 11.5px;
  }

  /* Floating Selection Comment Trigger */
  .selection-trigger {
    position: fixed;
    z-index: 50;
    display: none;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  }

  /* Comment Composer Modal/Popover */
  .composer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.42);
    z-index: 100;
    display: none;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .composer-backdrop.open {
    display: flex;
  }

  .composer-dialog {
    width: 100%;
    max-width: 480px;
    background: var(--doc-surface);
    border: 1px solid var(--doc-border);
    border-radius: 10px;
    padding: 16px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
  }

  .composer-title {
    font-size: 14px;
    font-weight: 700;
    margin: 0 0 10px;
  }

  .composer-quote {
    font-size: 12.5px;
    color: var(--doc-muted);
    background: var(--doc-bg);
    border-left: 3px solid var(--doc-accent);
    padding: 8px 10px;
    border-radius: 0 6px 6px 0;
    margin-bottom: 10px;
    max-height: 96px;
    overflow-y: auto;
    white-space: pre-wrap;
  }

  .composer-textarea {
    width: 100%;
    min-height: 96px;
    padding: 9px 10px;
    border-radius: 6px;
    border: 1px solid var(--doc-border);
    background: var(--doc-bg);
    color: var(--doc-text);
    font-family: inherit;
    font-size: 13.5px;
    resize: vertical;
    outline: none;
  }

  .composer-textarea:focus {
    border-color: var(--doc-accent);
  }

  .composer-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }

  .empty-state {
    text-align: center;
    padding: 64px 24px;
    color: var(--doc-muted);
  }

  .empty-state h2 {
    color: var(--doc-text);
    margin-bottom: 8px;
  }

  .hint-text {
    font-size: 12px;
    color: var(--doc-muted);
    line-height: 1.45;
  }`;
