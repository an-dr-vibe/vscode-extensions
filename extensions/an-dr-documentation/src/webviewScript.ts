export const WEBVIEW_SCRIPT = `(function () {
  const vscode = acquireVsCodeApi();

  const savedUiState = vscode.getState() || {};
  let state = {
    theme: 'vscode',
    workspaceName: 'Documentation',
    navTree: [],
    currentDoc: null,
    pageComments: [],
    allCommentCounts: {},
    canGoBack: false,
    canGoForward: false
  };

  let collapsedFolders = new Set();
  let navFilter = '';
  let showResolved = true;
  let pendingTarget = null;
  let editingCommentId = null;
  let commentsSidebarVisible = typeof savedUiState.commentsSidebarVisible === 'boolean'
    ? savedUiState.commentsSidebarVisible
    : null;
  let navSidebarVisible = typeof savedUiState.navSidebarVisible === 'boolean'
    ? savedUiState.navSidebarVisible
    : true;

  const els = {
    breadcrumbs: document.getElementById('breadcrumbs'),
    themeSelect: document.getElementById('themeSelect'),
    editSourceBtn: document.getElementById('editSourceBtn'),
    toggleNavBtn: document.getElementById('toggleNavBtn'),
    navBackBtn: document.getElementById('navBackBtn'),
    navForwardBtn: document.getElementById('navForwardBtn'),
    toggleRightBtn: document.getElementById('toggleRightBtn'),
    hideCommentsBtn: document.getElementById('hideCommentsBtn'),
    pageCommentsBadge: document.getElementById('pageCommentsBadge'),
    navSidebar: document.getElementById('navSidebar'),
    workspaceName: document.getElementById('workspaceName'),
    navSearch: document.getElementById('navSearch'),
    navTree: document.getElementById('navTree'),
    docMain: document.getElementById('docMain'),
    docContainer: document.getElementById('docContainer'),
    rightPanel: document.getElementById('rightPanel'),
    tocList: document.getElementById('tocList'),
    commentsList: document.getElementById('commentsList'),
    commentsHeaderTitle: document.getElementById('commentsHeaderTitle'),
    showResolvedToggle: document.getElementById('showResolvedToggle'),
    openMdExportBtn: document.getElementById('openMdExportBtn'),
    openJsonExportBtn: document.getElementById('openJsonExportBtn'),
    selectionCommentBtn: document.getElementById('selectionCommentBtn'),
    composerBackdrop: document.getElementById('composerBackdrop'),
    composerTitle: document.getElementById('composerTitle'),
    composerQuote: document.getElementById('composerQuote'),
    composerTextarea: document.getElementById('composerTextarea'),
    composerCancelBtn: document.getElementById('composerCancelBtn'),
    composerSaveBtn: document.getElementById('composerSaveBtn')
  };

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme || 'vscode');
    els.themeSelect.value = theme || 'vscode';
  }

  function renderBreadcrumbs() {
    const doc = state.currentDoc;
    if (!doc) {
      els.breadcrumbs.innerHTML = '<span>No document selected</span>';
      els.editSourceBtn.disabled = true;
      return;
    }
    els.editSourceBtn.disabled = false;
    els.breadcrumbs.innerHTML = doc.breadcrumbs
      .map((c, idx) => {
        const sep = idx > 0 ? '<span class="crumb-sep">/</span>' : '';
        const cls = c.isFile ? 'crumb-file' : '';
        return sep + '<span class="' + cls + '">' + escapeHtml(c.label) + '</span>';
      })
      .join('');
  }

  function filterNavNodes(nodes, query) {
    if (!query) return nodes;
    const q = query.toLowerCase();
    const out = [];
    for (const node of nodes) {
      if (node.kind === 'page') {
        if (
          node.page.title.toLowerCase().includes(q) ||
          node.page.relativePath.toLowerCase().includes(q)
        ) {
          out.push(node);
        }
      } else {
        const indexMatches = Boolean(
          node.indexPage &&
          (
            node.indexPage.title.toLowerCase().includes(q) ||
            node.indexPage.relativePath.toLowerCase().includes(q)
          )
        );
        const children = filterNavNodes(node.children, query);
        if (indexMatches || children.length > 0) {
          out.push({ ...node, children: indexMatches ? node.children : children });
        }
      }
    }
    return out;
  }

  function renderNavTree() {
    els.workspaceName.textContent = state.workspaceName || 'Documentation';
    const filtered = filterNavNodes(state.navTree, navFilter.trim());
    if (filtered.length === 0) {
      els.navTree.innerHTML = '<div class="hint-text" style="padding:12px;">No matching documentation pages.</div>';
      return;
    }
    const activePath = state.currentDoc ? state.currentDoc.page.relativePath : '';

    function renderNodes(nodes) {
      return nodes.map((node) => {
        if (node.kind === 'folder') {
          const hasChildren = node.children.length > 0;
          const isCollapsed = !navFilter && collapsedFolders.has(node.relativePath);
          const chevron = isCollapsed ? '▸' : '▾';
          if (node.indexPage) {
            const isActive = node.indexPage.relativePath === activePath;
            const count = node.openCommentCount || 0;
            const pill = count > 0 ? '<span class="nav-comment-pill">' + count + '</span>' : '';
            const toggleBtn = hasChildren
              ? '<button type="button" class="nav-chevron-btn" data-folder="' + escapeHtml(node.relativePath) + '" title="Expand or collapse nested pages" aria-label="Toggle nested pages">' + chevron + '</button>'
              : '<span class="nav-chevron-spacer"></span>';
            return (
              '<div class="nav-folder">' +
                '<div class="nav-page-item nav-index-page' + (isActive ? ' active' : '') + '" data-nav-path="' + escapeHtml(node.indexPage.relativePath) + '" title="' + escapeHtml(node.indexPage.relativePath) + '">' +
                  toggleBtn +
                  '<div class="nav-page-labels">' +
                    '<span class="nav-page-title">' + escapeHtml(node.indexPage.title) + '</span>' +
                    '<span class="nav-page-source">' + escapeHtml(node.name + '/' + node.indexPage.fileName) + '</span>' +
                  '</div>' +
                  pill +
                '</div>' +
                (hasChildren
                  ? '<div class="nav-folder-children' + (isCollapsed ? ' collapsed' : '') + '">' + renderNodes(node.children) + '</div>'
                  : '') +
              '</div>'
            );
          }
          return (
            '<div class="nav-folder">' +
              '<div class="nav-folder-header" data-folder="' + escapeHtml(node.relativePath) + '">' +
                '<span>' + chevron + '</span>' +
                '<span>' + escapeHtml(node.name) + '</span>' +
              '</div>' +
              '<div class="nav-folder-children' + (isCollapsed ? ' collapsed' : '') + '">' +
                renderNodes(node.children) +
              '</div>' +
            '</div>'
          );
        }
        const isActive = node.page.relativePath === activePath;
        const count = node.openCommentCount || 0;
        const pill = count > 0 ? '<span class="nav-comment-pill">' + count + '</span>' : '';
        return (
          '<div class="nav-page-item' + (isActive ? ' active' : '') + '" data-nav-path="' + escapeHtml(node.page.relativePath) + '" title="' + escapeHtml(node.page.relativePath) + '">' +
            '<div class="nav-page-labels">' +
              '<span class="nav-page-title">' + escapeHtml(node.page.title) + '</span>' +
              '<span class="nav-page-source">' + escapeHtml(node.page.fileName) + '</span>' +
            '</div>' +
            pill +
          '</div>'
        );
      }).join('');
    }

    els.navTree.innerHTML = renderNodes(filtered);
  }

  function renderDocument(preserveScroll) {
    const prevScroll = preserveScroll ? els.docMain.scrollTop : 0;
    const doc = state.currentDoc;

    if (!doc) {
      els.docContainer.innerHTML =
        '<div class="empty-state">' +
          '<h2>No Documentation Files Found</h2>' +
          '<p>Add Markdown files (<code>.md</code>) to your workspace or adjust <code>anDrDocumentation.include</code>.</p>' +
        '</div>';
      els.tocList.innerHTML = '';
      return;
    }

    const pagerPrev = doc.prevPage
      ? '<button type="button" class="pager-card prev" data-nav-path="' + escapeHtml(doc.prevPage.relativePath) + '">' +
          '<span class="pager-label">← Previous</span>' +
          '<span class="pager-title">' + escapeHtml(doc.prevPage.title) + '</span>' +
        '</button>'
      : '<div></div>';

    const pagerNext = doc.nextPage
      ? '<button type="button" class="pager-card next" data-nav-path="' + escapeHtml(doc.nextPage.relativePath) + '">' +
          '<span class="pager-label">Next →</span>' +
          '<span class="pager-title">' + escapeHtml(doc.nextPage.title) + '</span>' +
        '</button>'
      : '';

    els.docContainer.innerHTML =
      '<div class="doc-source-banner">' +
        '<span>Source: <span class="doc-source-path">' + escapeHtml(doc.page.relativePath) + '</span></span>' +
        '<span class="hint-text">Select text or click an image to comment</span>' +
      '</div>' +
      '<article class="doc-article" id="docArticle">' + doc.html + '</article>' +
      (doc.prevPage || doc.nextPage ? '<nav class="doc-pager">' + pagerPrev + pagerNext + '</nav>' : '');

    // Render TOC
    if (doc.headings.length === 0) {
      els.tocList.innerHTML = '<li class="hint-text">No subheadings</li>';
    } else {
      els.tocList.innerHTML = doc.headings
        .map((h) =>
          '<li class="toc-item level-' + h.level + '">' +
            '<a href="#' + escapeHtml(h.id) + '" data-toc-id="' + escapeHtml(h.id) + '">' + escapeHtml(h.text) + '</a>' +
          '</li>'
        )
        .join('');
    }

    applyCommentHighlights();
    void renderMermaidDiagrams();

    if (preserveScroll) {
      els.docMain.scrollTop = prevScroll;
    } else {
      els.docMain.scrollTop = 0;
    }
  }

  let mermaidRenderSeq = 0;

  function resolveMermaidTheme() {
    if (state.theme === 'dark') return 'dark';
    if (state.theme === 'light') return 'default';
    if (state.theme === 'sepia') return 'neutral';
    const isDark = document.body.classList.contains('vscode-dark') ||
      document.body.classList.contains('vscode-high-contrast');
    return isDark ? 'dark' : 'default';
  }

  async function renderMermaidDiagrams() {
    if (typeof window.mermaid === 'undefined') return;
    const article = document.getElementById('docArticle');
    if (!article) return;
    const frames = Array.from(article.querySelectorAll('.doc-mermaid-frame'));
    if (frames.length === 0) return;

    window.mermaid.initialize({
      startOnLoad: false,
      theme: resolveMermaidTheme(),
      securityLevel: 'strict'
    });

    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      const source = frame.getAttribute('data-mermaid-source') || '';
      const canvas = frame.querySelector('.doc-mermaid-canvas');
      if (!canvas || !source) continue;
      const renderId = 'an-dr-mermaid-' + (++mermaidRenderSeq) + '-' + i;
      try {
        const result = await window.mermaid.render(renderId, source);
        canvas.innerHTML = result.svg;
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        canvas.innerHTML =
          '<pre class="doc-mermaid-fallback">' + escapeHtml(source) + '</pre>' +
          '<div class="doc-mermaid-error">Mermaid render error: ' + escapeHtml(msg) + '</div>';
      }
    }
  }

  function applyCommentHighlights() {
    const article = document.getElementById('docArticle');
    if (!article) return;

    const visibleComments = state.pageComments.filter((c) => showResolved || c.status === 'open');

    // Mark images that have comments
    const imageCommentsBySrc = new Map();
    for (const c of visibleComments) {
      if (c.target.type === 'image') {
        const list = imageCommentsBySrc.get(c.target.imageSrc) || [];
        list.push(c);
        imageCommentsBySrc.set(c.target.imageSrc, list);
      }
    }

    article.querySelectorAll('.doc-image-frame').forEach((frame) => {
      const src = frame.getAttribute('data-original-src') || '';
      const matched = imageCommentsBySrc.get(src) || [];
      frame.classList.toggle('has-comment', matched.length > 0);
      const btn = frame.querySelector('.doc-image-comment-btn');
      if (btn) {
        btn.textContent = matched.length > 0 ? '💬 ' + matched.length + ' · Comment' : '💬 Comment';
      }
    });

    // Highlight text comments across inline elements and block boundaries
    const textComments = visibleComments.filter((c) => c.target.type === 'text' && c.target.selectedText);
    for (const comment of textComments) {
      highlightTextInElement(article, comment);
    }
  }

  function normalizeWs(value) {
    return String(value || '').replace(/\\s+/g, ' ').trim();
  }

  function findEnclosingBlock(node, root) {
    let el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    while (el && el !== root) {
      const tag = el.tagName;
      if (
        tag === 'P' || tag === 'LI' || tag === 'BLOCKQUOTE' || tag === 'PRE' ||
        tag === 'TD' || tag === 'TH' || tag === 'DIV' ||
        tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6'
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return root;
  }

  function highlightTextInElement(root, comment) {
    const needle = normalizeWs(comment.target.selectedText);
    if (!needle) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        if (node.parentElement && node.parentElement.closest('button')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    const blockMap = new Map();
    let nextBlockId = 1;
    let node;
    while ((node = walker.nextNode())) {
      const blockEl = findEnclosingBlock(node, root);
      let blockId = blockMap.get(blockEl);
      if (!blockId) {
        blockId = nextBlockId++;
        blockMap.set(blockEl, blockId);
      }
      textNodes.push({
        node,
        text: node.nodeValue,
        blockId,
        sourceLine: findSourceLine(node)
      });
    }

    const chars = [];
    const charMap = [];
    let lastWasSpace = true;
    let prevBlockId = null;

    for (let segIdx = 0; segIdx < textNodes.length; segIdx++) {
      const seg = textNodes[segIdx];
      if (prevBlockId !== null && seg.blockId !== prevBlockId && !lastWasSpace) {
        chars.push(' ');
        charMap.push(null);
        lastWasSpace = true;
      }
      prevBlockId = seg.blockId;

      const text = seg.text;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (/\\s/.test(ch)) {
          if (!lastWasSpace) {
            chars.push(' ');
            charMap.push({ segIdx, offset: i });
            lastWasSpace = true;
          }
        } else {
          chars.push(ch);
          charMap.push({ segIdx, offset: i });
          lastWasSpace = false;
        }
      }
    }

    const flatText = chars.join('');
    const candidates = [];
    let searchFrom = 0;
    while (searchFrom <= flatText.length - needle.length) {
      const idx = flatText.indexOf(needle, searchFrom);
      if (idx === -1) break;
      candidates.push(idx);
      searchFrom = idx + 1;
    }
    if (candidates.length === 0) return;

    const normBefore = normalizeWs(comment.target.contextBefore);
    const normAfter = normalizeWs(comment.target.contextAfter);
    const targetLine = comment.target.sourceLine;

    let bestStart = candidates[0];
    let bestScore = -Infinity;

    for (const startIdx of candidates) {
      let score = 0;
      if (normBefore) {
        const prefix = flatText.slice(Math.max(0, startIdx - normBefore.length - 4), startIdx).trim();
        if (prefix.endsWith(normBefore)) score += 10;
      }
      if (normAfter) {
        const endIdx = startIdx + needle.length;
        const suffix = flatText.slice(endIdx, endIdx + normAfter.length + 4).trim();
        if (suffix.startsWith(normAfter)) score += 10;
      }
      if (targetLine !== null && targetLine !== undefined) {
        const entry = charMap[startIdx];
        const segLine = entry ? textNodes[entry.segIdx].sourceLine : null;
        if (segLine !== null && segLine !== undefined) {
          const dist = Math.abs(segLine - targetLine);
          if (dist === 0) score += 6;
          else if (dist <= 3) score += 3;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestStart = startIdx;
      }
    }

    const bySegment = new Map();
    const bestEnd = bestStart + needle.length;
    for (let i = bestStart; i < bestEnd; i++) {
      const entry = charMap[i];
      if (!entry) continue;
      const existing = bySegment.get(entry.segIdx);
      if (!existing) {
        bySegment.set(entry.segIdx, { startOffset: entry.offset, endOffset: entry.offset + 1 });
      } else {
        existing.endOffset = Math.max(existing.endOffset, entry.offset + 1);
      }
    }

    const slices = Array.from(bySegment.entries()).sort((a, b) => b[0] - a[0]);
    const isResolved = comment.status === 'resolved';
    for (const [segIdx, slice] of slices) {
      const targetNode = textNodes[segIdx].node;
      try {
        const range = document.createRange();
        range.setStart(targetNode, slice.startOffset);
        range.setEnd(targetNode, slice.endOffset);
        const mark = document.createElement('mark');
        mark.className = isResolved ? 'doc-comment-mark resolved' : 'doc-comment-mark';
        mark.setAttribute('data-comment-id', comment.id);
        mark.title = comment.body;
        range.surroundContents(mark);
      } catch {
        // Skip slices that cannot be wrapped cleanly
      }
    }
  }

  function renderComments() {
    const openCount = state.pageComments.filter((c) => c.status === 'open').length;
    if (openCount > 0) {
      els.pageCommentsBadge.style.display = 'inline-flex';
      els.pageCommentsBadge.textContent = String(openCount);
    } else {
      els.pageCommentsBadge.style.display = 'none';
    }

    const visible = state.pageComments.filter((c) => showResolved || c.status === 'open');
    els.commentsHeaderTitle.textContent = 'Page Comments (' + visible.length + ')';

    if (visible.length === 0) {
      els.commentsList.innerHTML =
        '<div class="hint-text">No comments on this page yet. Highlight any text or click Comment on an image to add one.</div>';
      return;
    }

    els.commentsList.innerHTML = visible.map((c) => {
      const isResolved = c.status === 'resolved';
      const targetLabel = c.target.type === 'image'
        ? '🖼 Image: ' + escapeHtml(c.target.imageAlt || c.target.imageSrc)
        : '“' + escapeHtml(c.target.selectedText) + '”';
      const lineText = c.target.sourceLine ? 'Line ' + c.target.sourceLine : '';
      const statusBadge = isResolved ? '✓ Resolved' : '● Open';

      return (
        '<div class="comment-card' + (isResolved ? ' resolved' : '') + '" data-comment-card="' + escapeHtml(c.id) + '">' +
          '<div class="comment-meta">' +
            '<span>' + statusBadge + (lineText ? ' · ' + lineText : '') + '</span>' +
            '<span>' + escapeHtml(c.target.type) + '</span>' +
          '</div>' +
          '<div class="comment-target-quote">' + targetLabel + '</div>' +
          '<div class="comment-body">' + escapeHtml(c.body) + '</div>' +
          '<div class="comment-actions">' +
            '<button type="button" class="btn btn-sm" data-action="resolve" data-id="' + escapeHtml(c.id) + '">' +
              (isResolved ? 'Reopen' : 'Resolve') +
            '</button>' +
            '<button type="button" class="btn btn-sm" data-action="edit" data-id="' + escapeHtml(c.id) + '">Edit</button>' +
            '<button type="button" class="btn btn-sm" data-action="open-editor" data-id="' + escapeHtml(c.id) + '">Source</button>' +
            '<button type="button" class="btn btn-sm" data-action="delete" data-id="' + escapeHtml(c.id) + '" style="color:var(--doc-danger);">Delete</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function findNearestHeading(node) {
    const article = document.getElementById('docArticle');
    if (!article) return { heading: null, headingId: null };
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!el) return { heading: null, headingId: null };

    const headings = Array.from(article.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    let nearest = null;
    for (const h of headings) {
      const pos = h.compareDocumentPosition(el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING || h === el || h.contains(el)) {
        nearest = h;
      } else {
        break;
      }
    }
    return nearest
      ? { heading: (nearest.textContent || '').trim(), headingId: nearest.id || null }
      : { heading: null, headingId: null };
  }

  function findSourceLine(node) {
    let el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    while (el && el !== document.body) {
      const attr = el.getAttribute && el.getAttribute('data-source-line');
      if (attr) {
        const parsed = parseInt(attr, 10);
        if (!Number.isNaN(parsed)) return parsed;
      }
      el = el.parentElement;
    }
    return null;
  }

  function hideSelectionTrigger() {
    els.selectionCommentBtn.style.display = 'none';
  }

  function openComposer(title, quoteText, initialBody, onTarget, editId) {
    pendingTarget = onTarget;
    editingCommentId = editId || null;
    els.composerTitle.textContent = title;
    els.composerQuote.textContent = quoteText;
    els.composerTextarea.value = initialBody || '';
    els.composerBackdrop.classList.add('open');
    hideSelectionTrigger();
    setTimeout(() => els.composerTextarea.focus(), 10);
  }

  function closeComposer() {
    els.composerBackdrop.classList.remove('open');
    pendingTarget = null;
    editingCommentId = null;
  }

  function submitComposer() {
    const body = els.composerTextarea.value.trim();
    if (!body) return;

    if (editingCommentId) {
      vscode.postMessage({ type: 'editComment', id: editingCommentId, body });
    } else if (pendingTarget && state.currentDoc) {
      vscode.postMessage({
        type: 'createComment',
        payload: {
          file: state.currentDoc.page.relativePath,
          target: pendingTarget,
          body
        }
      });
    }
    closeComposer();
  }

  function focusCommentInView(commentId) {
    const card = els.commentsList.querySelector('[data-comment-card="' + CSS.escape(commentId) + '"]');
    if (card) {
      els.commentsList.querySelectorAll('.comment-card.selected').forEach((el) => el.classList.remove('selected'));
      card.classList.add('selected');
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const comment = state.pageComments.find((c) => c.id === commentId);
    if (!comment) return;

    const article = document.getElementById('docArticle');
    if (!article) return;

    if (comment.target.type === 'image') {
      const frame = article.querySelector('.doc-image-frame[data-original-src="' + CSS.escape(comment.target.imageSrc) + '"]');
      if (frame) {
        frame.scrollIntoView({ behavior: 'smooth', block: 'center' });
        frame.classList.add('active-pulse');
        setTimeout(() => frame.classList.remove('active-pulse'), 1800);
      }
    } else {
      const marks = Array.from(
        article.querySelectorAll('mark.doc-comment-mark[data-comment-id="' + CSS.escape(commentId) + '"]')
      );
      if (marks.length > 0) {
        marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        marks.forEach((m) => m.classList.add('active-pulse'));
        setTimeout(() => marks.forEach((m) => m.classList.remove('active-pulse')), 1800);
      } else if (comment.target.headingId) {
        const headingEl = document.getElementById(comment.target.headingId);
        if (headingEl) headingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  // Event listeners
  function persistUiState() {
    vscode.setState({
      commentsSidebarVisible,
      navSidebarVisible
    });
  }

  function applySidebarVisibility() {
    const showComments = commentsSidebarVisible !== false;
    els.rightPanel.classList.toggle('collapsed', !showComments);
    els.toggleRightBtn.classList.toggle('btn-active', showComments);
    els.toggleRightBtn.setAttribute('aria-pressed', String(showComments));

    els.navSidebar.classList.toggle('collapsed', !navSidebarVisible);
    els.toggleNavBtn.classList.toggle('btn-active', navSidebarVisible);
  }

  function renderHistoryButtons() {
    els.navBackBtn.disabled = !state.canGoBack;
    els.navForwardBtn.disabled = !state.canGoForward;
  }

  els.themeSelect.addEventListener('change', () => {
    const theme = els.themeSelect.value;
    state.theme = theme;
    applyTheme(theme);
    void renderMermaidDiagrams();
    vscode.postMessage({ type: 'setTheme', theme });
  });

  els.toggleNavBtn.addEventListener('click', () => {
    navSidebarVisible = !navSidebarVisible;
    applySidebarVisibility();
    persistUiState();
  });

  els.navBackBtn.addEventListener('click', () => {
    if (state.canGoBack) {
      vscode.postMessage({ type: 'navigateBack' });
    }
  });

  els.navForwardBtn.addEventListener('click', () => {
    if (state.canGoForward) {
      vscode.postMessage({ type: 'navigateForward' });
    }
  });

  els.toggleRightBtn.addEventListener('click', () => {
    commentsSidebarVisible = commentsSidebarVisible === false ? true : false;
    applySidebarVisibility();
    persistUiState();
  });

  els.hideCommentsBtn.addEventListener('click', () => {
    commentsSidebarVisible = false;
    applySidebarVisibility();
    persistUiState();
  });

  // Keyboard shortcuts (Alt+Left / Alt+Right) and mouse Back/Forward buttons
  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'ArrowLeft' && state.canGoBack) {
        e.preventDefault();
        vscode.postMessage({ type: 'navigateBack' });
      } else if (e.key === 'ArrowRight' && state.canGoForward) {
        e.preventDefault();
        vscode.postMessage({ type: 'navigateForward' });
      }
    }
  });

  document.addEventListener('mouseup', (e) => {
    if (e.button === 3 && state.canGoBack) {
      e.preventDefault();
      vscode.postMessage({ type: 'navigateBack' });
    } else if (e.button === 4 && state.canGoForward) {
      e.preventDefault();
      vscode.postMessage({ type: 'navigateForward' });
    }
  });

  els.editSourceBtn.addEventListener('click', () => {
    if (state.currentDoc) {
      vscode.postMessage({ type: 'openInEditor', relativePath: state.currentDoc.page.relativePath });
    }
  });

  els.navSearch.addEventListener('input', () => {
    navFilter = els.navSearch.value;
    renderNavTree();
  });

  els.showResolvedToggle.addEventListener('change', () => {
    showResolved = els.showResolvedToggle.checked;
    renderComments();
    renderDocument(true);
  });

  els.openMdExportBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'openCommentsExport' });
  });

  els.openJsonExportBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'openCommentsJson' });
  });

  els.navTree.addEventListener('click', (e) => {
    const chevronBtn = e.target.closest('.nav-chevron-btn[data-folder]');
    if (chevronBtn) {
      e.stopPropagation();
      const folderPath = chevronBtn.getAttribute('data-folder');
      if (collapsedFolders.has(folderPath)) {
        collapsedFolders.delete(folderPath);
      } else {
        collapsedFolders.add(folderPath);
      }
      renderNavTree();
      return;
    }

    const folderEl = e.target.closest('.nav-folder-header');
    if (folderEl) {
      const folderPath = folderEl.getAttribute('data-folder');
      if (collapsedFolders.has(folderPath)) {
        collapsedFolders.delete(folderPath);
      } else {
        collapsedFolders.add(folderPath);
      }
      renderNavTree();
      return;
    }

    const pageEl = e.target.closest('[data-nav-path]');
    if (pageEl) {
      const targetPath = pageEl.getAttribute('data-nav-path');
      vscode.postMessage({ type: 'navigatePage', relativePath: targetPath });
    }
  });

  els.tocList.addEventListener('click', (e) => {
    const link = e.target.closest('[data-toc-id]');
    if (!link) return;
    e.preventDefault();
    const id = link.getAttribute('data-toc-id');
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  els.docContainer.addEventListener('click', (e) => {
    // Pager navigation
    const pager = e.target.closest('.pager-card[data-nav-path]');
    if (pager) {
      vscode.postMessage({ type: 'navigatePage', relativePath: pager.getAttribute('data-nav-path') });
      return;
    }

    // Diagram comment button
    const mermaidBtn = e.target.closest('.doc-mermaid-frame .doc-image-comment-btn');
    if (mermaidBtn) {
      const frame = mermaidBtn.closest('.doc-mermaid-frame');
      if (frame) {
        const sourceLine = findSourceLine(frame);
        const { heading, headingId } = findNearestHeading(frame);
        const diagId = 'mermaid-diagram' + (sourceLine ? '@line-' + sourceLine : '');
        openComposer(
          'Comment on Diagram',
          'Mermaid diagram' + (sourceLine ? ' (line ' + sourceLine + ')' : ''),
          '',
          { type: 'image', imageSrc: diagId, imageAlt: 'Mermaid diagram', heading, headingId, sourceLine }
        );
      }
      return;
    }

    // Image comment button or clicking an image directly
    const imgBtn = e.target.closest('.doc-image-comment-btn');
    const imgEl = e.target.closest('.doc-image-frame img');
    if (imgBtn || imgEl) {
      const frame = (imgBtn || imgEl).closest('.doc-image-frame');
      if (frame) {
        const imageSrc = frame.getAttribute('data-original-src') || '';
        const imageAlt = frame.getAttribute('data-image-alt') || '';
        const sourceLine = findSourceLine(frame);
        const { heading, headingId } = findNearestHeading(frame);
        openComposer(
          'Comment on Image',
          'Image: ' + imageSrc + (imageAlt ? ' (alt: "' + imageAlt + '")' : ''),
          '',
          { type: 'image', imageSrc, imageAlt, heading, headingId, sourceLine }
        );
      }
      return;
    }

    // Clicking an inline comment highlight
    const mark = e.target.closest('mark.doc-comment-mark');
    if (mark) {
      const id = mark.getAttribute('data-comment-id');
      if (id) {
        commentsSidebarVisible = true;
        applySidebarVisibility();
        persistUiState();
        focusCommentInView(id);
      }
      return;
    }

    // Links inside Markdown
    const link = e.target.closest('a.doc-link');
    if (link) {
      e.preventDefault();
      const external = link.getAttribute('data-external-href');
      if (external) {
        vscode.postMessage({ type: 'openExternal', url: external });
        return;
      }
      const docPath = link.getAttribute('data-doc-path');
      const anchor = link.getAttribute('data-anchor') || undefined;
      if (docPath) {
        vscode.postMessage({ type: 'navigatePage', relativePath: docPath, anchor });
        return;
      }
      if (anchor) {
        const target = document.getElementById(anchor);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  });

  // Text selection detection inside article
  document.addEventListener('mouseup', () => {
    setTimeout(() => {
      const article = document.getElementById('docArticle');
      const sel = window.getSelection();
      if (!article || !sel || sel.isCollapsed) {
        hideSelectionTrigger();
        return;
      }
      const selectedText = sel.toString().trim();
      if (!selectedText) {
        hideSelectionTrigger();
        return;
      }
      const range = sel.getRangeAt(0);
      if (!article.contains(range.commonAncestorContainer)) {
        hideSelectionTrigger();
        return;
      }

      const rect = range.getBoundingClientRect();
      const top = Math.max(54, rect.top - 38);
      const left = Math.min(window.innerWidth - 200, Math.max(12, rect.left + rect.width / 2 - 80));
      els.selectionCommentBtn.style.top = top + 'px';
      els.selectionCommentBtn.style.left = left + 'px';
      els.selectionCommentBtn.style.display = 'inline-flex';
    }, 10);
  });

  els.selectionCommentBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });

  els.selectionCommentBtn.addEventListener('click', () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const selectedText = sel.toString().trim();
    if (!selectedText) return;

    const range = sel.getRangeAt(0);
    const startContainerText = range.startContainer.textContent || '';
    const endContainerText = range.endContainer.textContent || '';
    const contextBefore = startContainerText.slice(Math.max(0, range.startOffset - 40), range.startOffset).trim();
    const contextAfter = endContainerText.slice(range.endOffset, range.endOffset + 40).trim();
    const sourceLine = findSourceLine(range.startContainer);
    const { heading, headingId } = findNearestHeading(range.startContainer);

    openComposer(
      'Comment on Selected Text',
      '“' + selectedText + '”',
      '',
      {
        type: 'text',
        selectedText,
        contextBefore,
        contextAfter,
        heading,
        headingId,
        sourceLine
      }
    );
  });

  // Comments list interactions
  els.commentsList.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('button[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const action = actionBtn.getAttribute('data-action');
      const id = actionBtn.getAttribute('data-id');
      const comment = state.pageComments.find((c) => c.id === id);
      if (!comment) return;

      if (action === 'resolve') {
        vscode.postMessage({ type: 'toggleResolveComment', id });
      } else if (action === 'delete') {
        vscode.postMessage({ type: 'deleteComment', id });
      } else if (action === 'open-editor') {
        vscode.postMessage({
          type: 'openInEditor',
          relativePath: comment.file,
          line: comment.target.sourceLine || undefined
        });
      } else if (action === 'edit') {
        const quote = comment.target.type === 'image'
          ? 'Image: ' + comment.target.imageSrc
          : '“' + comment.target.selectedText + '”';
        openComposer('Edit Comment', quote, comment.body, null, comment.id);
      }
      return;
    }

    const card = e.target.closest('.comment-card[data-comment-card]');
    if (card) {
      focusCommentInView(card.getAttribute('data-comment-card'));
    }
  });

  // Composer controls
  els.composerCancelBtn.addEventListener('click', closeComposer);
  els.composerSaveBtn.addEventListener('click', submitComposer);
  els.composerBackdrop.addEventListener('click', (e) => {
    if (e.target === els.composerBackdrop) closeComposer();
  });
  els.composerTextarea.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitComposer();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeComposer();
    }
  });

  // Receive state from extension host
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || msg.type !== 'state') return;

    const prevPath = state.currentDoc ? state.currentDoc.page.relativePath : null;
    state = {
      theme: msg.theme,
      workspaceName: msg.workspaceName,
      navTree: msg.navTree,
      currentDoc: msg.currentDoc,
      pageComments: msg.pageComments,
      allCommentCounts: msg.allCommentCounts,
      canGoBack: Boolean(msg.canGoBack),
      canGoForward: Boolean(msg.canGoForward)
    };

    if (commentsSidebarVisible === null) {
      commentsSidebarVisible = msg.defaultShowCommentsSidebar !== false;
    }

    const nextPath = state.currentDoc ? state.currentDoc.page.relativePath : null;
    const keepScroll = Boolean(msg.preserveScroll && prevPath === nextPath);

    applyTheme(state.theme);
    applySidebarVisibility();
    renderHistoryButtons();
    renderBreadcrumbs();
    renderNavTree();
    renderDocument(keepScroll);
    renderComments();

    if (msg.focusCommentId) {
      commentsSidebarVisible = true;
      applySidebarVisibility();
      persistUiState();
      setTimeout(() => focusCommentInView(msg.focusCommentId), 60);
    } else if (msg.anchor) {
      const target = document.getElementById(msg.anchor);
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
      }
    }
  });

  vscode.postMessage({ type: 'ready' });
})();`;
