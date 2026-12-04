// Runs inside the Review Browser page and draws the review UI on top of it: a comment box
// opened by "Add Review Comment", and a marker on every block that has a thread, which opens
// the thread to read, reply, resolve, or reopen. The extension stores the comments; this
// script only sends what the user typed and draws what it receives.
(function () {
    const vscode = acquireVsCodeApi();
    const BLOCKS = 'p, li, td, th, h1, h2, h3, h4, h5, h6, pre, blockquote, dt, dd, figcaption, caption, summary, label, button, text, foreignObject div';
    const PREFIX = 'andr-rv';

    let lastBlock = null;
    let lastQuote = '';
    // For a right-click on a picture: its src and the clicked spot as fractions of its size.
    let lastImage = null;
    let threads = [];
    let openPopup = null;
    let openPin = null;

    const style = document.createElement('style');
    style.textContent = `
        .${PREFIX}-layer { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 2147483000; }
        .${PREFIX}-marked { outline: 2px solid rgba(255, 196, 0, 0.8); outline-offset: 2px; border-radius: 2px; }
        .${PREFIX}-marked.${PREFIX}-resolved { outline-color: rgba(128, 128, 128, 0.5); }
        .${PREFIX}-badge { position: absolute; font: 12px/1.6 system-ui, sans-serif; padding: 0 6px;
            border-radius: 9px; background: #ffc400; color: #000; cursor: pointer; border: none; }
        .${PREFIX}-badge.${PREFIX}-resolved { background: #999; color: #fff; }
        .${PREFIX}-popup { position: absolute; width: 340px; max-width: 90vw; box-sizing: border-box;
            font: 13px/1.45 system-ui, sans-serif; color: #1f1f1f; background: #fff; padding: 10px;
            border: 1px solid #c8c8c8; border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,0.25); }
        .${PREFIX}-popup blockquote { margin: 0 0 8px; padding: 2px 8px; border-left: 3px solid #ffc400;
            color: #555; max-height: 5em; overflow: auto; white-space: pre-wrap; }
        .${PREFIX}-comment { margin: 0 0 8px; padding-bottom: 6px; border-bottom: 1px solid #eee; white-space: pre-wrap; }
        .${PREFIX}-meta { color: #777; font-size: 11px; }
        .${PREFIX}-delete { float: right; border: none; background: none; cursor: pointer; padding: 0 2px;
            font-size: 12px; opacity: 0.6; }
        .${PREFIX}-delete:hover { opacity: 1; }
        .${PREFIX}-popup textarea { width: 100%; box-sizing: border-box; min-height: 64px; font: inherit;
            padding: 6px; border: 1px solid #c8c8c8; border-radius: 4px; resize: vertical; }
        .${PREFIX}-actions { display: flex; gap: 6px; justify-content: flex-end; margin-top: 6px; }
        .${PREFIX}-actions button { font: inherit; padding: 2px 10px; border-radius: 4px; cursor: pointer;
            border: 1px solid #c8c8c8; background: #f3f3f3; color: #1f1f1f; }
        .${PREFIX}-actions button.${PREFIX}-primary { background: #0e639c; border-color: #0e639c; color: #fff; }
        .${PREFIX}-error { color: #b00020; }
    `;
    document.head.appendChild(style);

    const layer = document.createElement('div');
    layer.className = `${PREFIX}-layer`;
    document.body.appendChild(layer);

    const normalize = (text) => String(text || '').replace(/\s+/g, ' ').trim();
    const isOurs = (node) => node instanceof Element && node.closest(`.${PREFIX}-layer`);

    function blockOf(node) {
        const element = node instanceof Element ? node : node && node.parentElement;
        return element ? (element.closest(BLOCKS) || element) : null;
    }

    document.addEventListener('contextmenu', function (event) {
        if (isOurs(event.target)) {
            return;
        }
        const image = event.target instanceof Element ? event.target.closest('img') : null;
        if (image && image.getAttribute('src')) {
            const rect = image.getBoundingClientRect();
            lastBlock = image;
            lastImage = {
                src: image.getAttribute('src'),
                x: rect.width ? (event.clientX - rect.left) / rect.width : 0.5,
                y: rect.height ? (event.clientY - rect.top) / rect.height : 0.5,
            };
            lastQuote = '';
        } else {
            lastBlock = blockOf(event.target);
            lastImage = null;
            lastQuote = normalize(window.getSelection());
        }
        // Tells VS Code which page the menu was opened in; the comment itself stays here.
        (lastBlock || document.body).setAttribute('data-vscode-context',
            JSON.stringify({ anDrReviewSource: window.__anDrReviewSource }));
    }, true);

    function place(element, anchor) {
        const rect = anchor ? anchor.getBoundingClientRect() : { left: 20, bottom: 20 };
        const left = Math.min(rect.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - 360);
        element.style.left = `${Math.max(left, window.scrollX + 8)}px`;
        element.style.top = `${rect.bottom + window.scrollY + 6}px`;
    }

    function closePopup() {
        if (openPin) {
            openPin.remove();
            openPin = null;
        }
        if (openPopup) {
            openPopup.remove();
            openPopup = null;
        }
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className.split(' ').map((name) => `${PREFIX}-${name}`).join(' ');
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    function button(label, onClick, primary) {
        const node = el('button', primary ? 'primary' : '', label);
        node.type = 'button';
        node.addEventListener('click', onClick);
        return node;
    }

    // A text box with Cancel and a submit button; Ctrl/Cmd+Enter submits, Escape cancels.
    function editor(popup, submitLabel, onSubmit) {
        const area = document.createElement('textarea');
        area.placeholder = 'Write a review comment';
        const submit = () => {
            const text = area.value.trim();
            if (text) {
                onSubmit(text);
                closePopup();
            }
        };
        area.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                submit();
            } else if (event.key === 'Escape') {
                closePopup();
            }
        });
        const actions = el('div', 'actions');
        actions.append(button('Cancel', closePopup), button(submitLabel, submit, true));
        popup.append(area, actions);
        setTimeout(() => area.focus(), 0);
    }

    const imageLabel = (src, point) => `Image ${src}` + (point ? ` at ${Math.round(point.x * 100)}% × ${Math.round(point.y * 100)}%` : '');

    function openCompose() {
        closePopup();
        const popup = el('div', 'popup');
        if (lastImage) {
            const image = lastImage;
            popup.append(el('blockquote', '', imageLabel(image.src, image)));
            editor(popup, 'Comment', (text) => vscode.postMessage({ type: 'add', text, quote: '', anchor: '', image }));
            layer.appendChild(popup);
            place(popup, lastBlock);
            openPopup = popup;
            // Marks the spot being commented until the box closes.
            const rect = lastBlock.getBoundingClientRect();
            const pin = el('div', 'badge', '📍');
            pin.style.left = `${rect.left + window.scrollX + image.x * rect.width - 10}px`;
            pin.style.top = `${rect.top + window.scrollY + image.y * rect.height - 10}px`;
            layer.appendChild(pin);
            openPin = pin;
            return;
        }
        const anchorText = lastQuote || normalize(lastBlock && lastBlock.textContent).slice(0, 200);
        if (lastQuote) {
            popup.append(el('blockquote', '', lastQuote));
        }
        const quote = lastQuote;
        editor(popup, 'Comment', (text) => vscode.postMessage({ type: 'add', text, quote, anchor: anchorText }));
        layer.appendChild(popup);
        place(popup, lastBlock);
        openPopup = popup;
    }

    function openThread(thread, anchor) {
        closePopup();
        const popup = el('div', 'popup');
        if (thread.image) {
            popup.append(el('blockquote', '', imageLabel(thread.image.src, thread.image)));
        } else if (thread.anchor) {
            popup.append(el('blockquote', '', thread.anchor));
        }
        for (const comment of thread.comments) {
            const item = el('div', 'comment');
            const meta = el('div', 'meta', [comment.author, new Date(comment.timestamp).toLocaleString()].filter(Boolean).join(' · '));
            const remove = el('button', 'delete', '🗑');
            remove.type = 'button';
            remove.title = thread.comments.length === 1 ? 'Delete comment and thread' : 'Delete comment';
            remove.addEventListener('click', () => {
                vscode.postMessage({ type: 'delete', threadId: thread.id, commentId: comment.id });
                closePopup();
            });
            meta.append(remove);
            item.append(meta, document.createTextNode(comment.body));
            popup.append(item);
        }
        editor(popup, 'Reply', (text) => vscode.postMessage({ type: 'reply', threadId: thread.id, text }));
        const actions = popup.querySelector(`.${PREFIX}-actions`);
        actions.prepend(button(thread.resolved ? 'Reopen' : 'Resolve', () => {
            vscode.postMessage({ type: 'resolve', threadId: thread.id, resolved: !thread.resolved });
            closePopup();
        }));
        layer.appendChild(popup);
        place(popup, anchor);
        openPopup = popup;
    }

    // The smallest block whose text contains the thread's anchor text.
    function findBlock(anchorText) {
        const wanted = normalize(anchorText);
        if (!wanted) {
            return null;
        }
        let best = null;
        for (const candidate of document.body.querySelectorAll(BLOCKS)) {
            if (isOurs(candidate)) {
                continue;
            }
            const text = normalize(candidate.textContent);
            if (text.includes(wanted) && (!best || text.length < normalize(best.textContent).length)) {
                best = candidate;
            }
        }
        return best;
    }

    // Scrolls to a thread's marker and opens the thread.
    function focusThread(threadId) {
        const thread = threads.find((item) => item.id === threadId);
        if (!thread) {
            return;
        }
        drawMarkers();
        const badge = [...layer.querySelectorAll(`.${PREFIX}-badge`)].find((item) => item.dataset.thread === threadId);
        if (!badge) {
            return;
        }
        badge.scrollIntoView({ block: 'center' });
        badge.click();
    }

    function drawMarkers() {
        for (const marked of document.querySelectorAll(`.${PREFIX}-marked`)) {
            marked.classList.remove(`${PREFIX}-marked`, `${PREFIX}-resolved`);
        }
        for (const badge of layer.querySelectorAll(`.${PREFIX}-badge`)) {
            badge.remove();
        }
        for (const thread of threads) {
            if (thread.image) {
                drawImagePin(thread);
                continue;
            }
            const block = findBlock(thread.anchor);
            if (!block) {
                continue;
            }
            block.classList.add(`${PREFIX}-marked`);
            const badge = el('button', thread.resolved ? 'badge resolved' : 'badge', `💬 ${thread.comments.length}`);
            badge.type = 'button';
            badge.title = thread.resolved ? 'Resolved review thread' : 'Review thread';
            if (thread.resolved) {
                block.classList.add(`${PREFIX}-resolved`);
            }
            const rect = block.getBoundingClientRect();
            badge.style.left = `${rect.right + window.scrollX + 6}px`;
            badge.style.top = `${rect.top + window.scrollY}px`;
            badge.dataset.thread = thread.id;
            badge.addEventListener('click', () => openThread(thread, block));
            layer.appendChild(badge);
        }
    }

    // A badge on the commented spot of the picture, so the comment shows what it points at.
    function drawImagePin(thread) {
        const image = [...document.images].find((item) => item.getAttribute('src') === thread.image.src);
        if (!image) {
            return;
        }
        const rect = image.getBoundingClientRect();
        const badge = el('button', thread.resolved ? 'badge resolved' : 'badge', `📍 ${thread.comments.length}`);
        badge.type = 'button';
        badge.title = thread.resolved ? 'Resolved review thread' : 'Review thread';
        badge.style.left = `${rect.left + window.scrollX + thread.image.x * rect.width - 10}px`;
        badge.style.top = `${rect.top + window.scrollY + thread.image.y * rect.height - 10}px`;
        badge.dataset.thread = thread.id;
        badge.addEventListener('click', () => openThread(thread, badge));
        layer.appendChild(badge);
    }

    function showError(text) {
        closePopup();
        const popup = el('div', 'popup');
        popup.append(el('div', 'error', text));
        const actions = el('div', 'actions');
        actions.append(button('Close', closePopup));
        popup.append(actions);
        layer.appendChild(popup);
        place(popup, lastBlock);
        openPopup = popup;
    }

    window.addEventListener('message', (event) => {
        const message = event.data;
        if (message.type === 'compose') {
            openCompose();
        } else if (message.type === 'threads') {
            threads = message.threads;
            drawMarkers();
        } else if (message.type === 'focus') {
            // Wait for pictures to load: until then markers below them sit too high.
            if (document.readyState === 'complete') {
                focusThread(message.threadId);
            } else {
                window.addEventListener('load', () => focusThread(message.threadId), { once: true });
            }
        } else if (message.type === 'error') {
            showError(message.text);
        }
    });
    window.addEventListener('resize', drawMarkers);
    window.addEventListener('load', drawMarkers);
    // Pictures change size as they load, which moves every marker below them.
    document.addEventListener('load', (event) => {
        if (event.target instanceof HTMLImageElement) {
            drawMarkers();
        }
    }, true);
    vscode.postMessage({ type: 'ready' });
})();
