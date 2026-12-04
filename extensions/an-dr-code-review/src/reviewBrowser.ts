import * as vscode from 'vscode';
import { randomUUID } from 'crypto';
import { loadReviewData, onDidChangeReviewData, relativeFilePath, saveReviewData } from './reviewStore';
import { newStoredComment, reloadCommentThreads } from './commentController';

/** The webview type of the Review Browser; menus match it as webviewId. */
export const REVIEW_BROWSER_VIEW_TYPE = 'anDrReviewBrowser';

function escapeHtmlAttribute(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Renders a local HTML file in a webview with the comment script added. A <base> points
 * relative links (styles, images, scripts) at the file's folder.
 */
function renderPage(webview: vscode.Webview, fileUri: vscode.Uri, html: string, scriptUri: vscode.Uri): string {
    const folderUri = webview.asWebviewUri(vscode.Uri.joinPath(fileUri, '..'));
    const injected = [
        `<base href="${escapeHtmlAttribute(folderUri.toString())}/">`,
        `<script>window.__anDrReviewSource = ${JSON.stringify(fileUri.toString())};</script>`,
        // defer: the script draws into document.body, which does not exist yet in <head>.
        `<script defer src="${escapeHtmlAttribute(webview.asWebviewUri(scriptUri).toString())}"></script>`,
    ].join('');
    const head = html.match(/<head[^>]*>/i);
    if (head?.index !== undefined) {
        const at = head.index + head[0].length;
        return html.slice(0, at) + injected + html.slice(at);
    }
    return injected + html;
}

/** A message the page sends: the user's input, or that it is ready for the threads. */
type PageMessage =
    | { type: 'ready' }
    | { type: 'add'; text: string; quote: string; anchor: string; image?: { src: string; x: number; y: number } }
    | { type: 'reply'; threadId: string; text: string }
    | { type: 'resolve'; threadId: string; resolved: boolean }
    | { type: 'delete'; threadId: string; commentId: string };

/** The workspace-relative path comments use, or undefined for a file outside the first folder. */
function reviewPath(uri: vscode.Uri): string | undefined {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri;
    if (!root || uri.scheme !== 'file') {
        return undefined;
    }
    const rootPrefix = root.path.endsWith('/') ? root.path : `${root.path}/`;
    return uri.path.startsWith(rootPrefix) ? relativeFilePath(root, uri) : undefined;
}

/**
 * Registers the Review Browser as a custom editor for HTML files, so it appears in the editor
 * selector ("Open With", the editor-title picker) next to the text editor and other viewers.
 * Comments are written and read on the page itself; each thread is stored on the HTML source
 * line where its text starts, so it also shows in the Comments view and the exports.
 */
export function registerReviewBrowser(context: vscode.ExtensionContext): void {
    const scriptUri = vscode.Uri.joinPath(context.extensionUri, 'preview', 'review-browser.js');
    const panels = new Map<vscode.WebviewPanel, vscode.TextDocument>();
    // Pages that have loaded their script and can take messages.
    const readyPanels = new WeakSet<vscode.WebviewPanel>();
    // Threads to open once a page that is still loading is ready, by document URI.
    const pendingFocus = new Map<string, string>();

    async function sendThreads(panel: vscode.WebviewPanel, document: vscode.TextDocument): Promise<void> {
        const file = reviewPath(document.uri);
        const data = await loadReviewData();
        const threads = file ? data.threads.filter((thread) => thread.file === file) : [];
        await panel.webview.postMessage({ type: 'threads', threads });
    }

    async function handleMessage(panel: vscode.WebviewPanel, document: vscode.TextDocument, message: PageMessage): Promise<void> {
        if (message.type === 'ready') {
            readyPanels.add(panel);
            await sendThreads(panel, document);
            const threadId = pendingFocus.get(document.uri.toString());
            if (threadId) {
                pendingFocus.delete(document.uri.toString());
                await panel.webview.postMessage({ type: 'focus', threadId });
            }
            return;
        }
        const file = reviewPath(document.uri);
        if (!file) {
            await panel.webview.postMessage({ type: 'error', text: 'Only files inside the first workspace folder can be commented.' });
            return;
        }
        const data = await loadReviewData();
        if (message.type === 'add') {
            const source = document.getText();
            const line = (message.image && findSourceLine(source, message.image.src))
                ?? findTextLine(source, message.quote) ?? findTextLine(source, message.anchor) ?? 0;
            data.threads.push({
                id: randomUUID(),
                file,
                line,
                endLine: line,
                resolved: false,
                comments: [newStoredComment(message.text)],
                ...(message.image
                    ? { image: message.image, anchor: `Image ${message.image.src}` }
                    : { anchor: message.quote || message.anchor }),
            });
        } else {
            const thread = data.threads.find((item) => item.id === message.threadId);
            if (!thread) {
                return;
            }
            if (message.type === 'reply') {
                thread.comments.push(newStoredComment(message.text));
            } else if (message.type === 'delete') {
                // As in the editor: removing the last comment removes the thread.
                thread.comments = thread.comments.filter((item) => item.id !== message.commentId);
                if (thread.comments.length === 0) {
                    data.threads.splice(data.threads.indexOf(thread), 1);
                }
            } else {
                thread.resolved = message.resolved;
            }
        }
        await saveReviewData(data);
        await reloadCommentThreads();
    }

    const provider: vscode.CustomTextEditorProvider = {
        resolveCustomTextEditor(document, panel) {
            const roots = [vscode.Uri.joinPath(document.uri, '..'), vscode.Uri.joinPath(context.extensionUri, 'preview')];
            for (const folder of vscode.workspace.workspaceFolders ?? []) {
                roots.push(folder.uri);
            }
            panel.webview.options = { enableScripts: true, localResourceRoots: roots };
            panels.set(panel, document);
            const render = () => {
                panel.webview.html = renderPage(panel.webview, document.uri, document.getText(), scriptUri);
            };
            const subscriptions = [
                vscode.workspace.onDidChangeTextDocument((event) => {
                    if (event.document.uri.toString() === document.uri.toString()) {
                        render();
                    }
                }),
                panel.webview.onDidReceiveMessage((message: PageMessage) => {
                    handleMessage(panel, document, message).catch((error) =>
                        vscode.window.showErrorMessage(`Code Review: ${error instanceof Error ? error.message : error}`));
                }),
            ];
            panel.onDidDispose(() => {
                panels.delete(panel);
                subscriptions.forEach((item) => item.dispose());
            });
            render();
        },
    };

    context.subscriptions.push(
        vscode.window.registerCustomEditorProvider(REVIEW_BROWSER_VIEW_TYPE, provider, {
            webviewOptions: { retainContextWhenHidden: true },
        }),
        // Redraw markers wherever the data changes: here, in the editor, or on disk.
        onDidChangeReviewData(() => {
            for (const [panel, document] of panels) {
                void sendThreads(panel, document);
            }
        }),
        // The page's context menu: tell the page that was right-clicked to open its comment box.
        vscode.commands.registerCommand('an-dr-code-review.addCommentInBrowser', (args?: { anDrReviewSource?: string }) => {
            for (const [panel, document] of panels) {
                if (panel.active && (!args?.anDrReviewSource || args.anDrReviewSource === document.uri.toString())) {
                    void panel.webview.postMessage({ type: 'compose' });
                    return;
                }
            }
        }),
        // From the Comments view: open the page and scroll to the thread, opened.
        vscode.commands.registerCommand('an-dr-code-review.revealInReviewBrowser', async (file: string, threadId: string) => {
            const root = vscode.workspace.workspaceFolders?.[0]?.uri;
            if (!root) {
                return;
            }
            const uri = vscode.Uri.joinPath(root, file);
            await vscode.commands.executeCommand('vscode.openWith', uri, REVIEW_BROWSER_VIEW_TYPE);
            for (const [panel, document] of panels) {
                if (document.uri.toString() === uri.toString() && readyPanels.has(panel)) {
                    await panel.webview.postMessage({ type: 'focus', threadId });
                    return;
                }
            }
            pendingFocus.set(uri.toString(), threadId);
        }),
        vscode.commands.registerCommand('an-dr-code-review.openReviewBrowser', (uri?: vscode.Uri) => {
            const fileUri = uri instanceof vscode.Uri ? uri : vscode.window.activeTextEditor?.document.uri;
            if (!fileUri || !/\.html?$/i.test(fileUri.path)) {
                vscode.window.showWarningMessage('Code Review: pick a local .html file to open in the Review Browser.');
                return;
            }
            return vscode.commands.executeCommand('vscode.openWith', fileUri, REVIEW_BROWSER_VIEW_TYPE);
        }),
    );
}

/**
 * Finds the zero-based line in HTML source where the given rendered text starts. Words may be
 * separated in the source by whitespace, tags, or entities. Returns undefined when not found.
 */
export function findTextLine(source: string, text: string): number | undefined {
    const words = text.split(/\s+/).filter(Boolean).slice(0, 12);
    if (words.length === 0) {
        return undefined;
    }
    const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const gap = '(?:\\s|<[^>]*>|&[#a-zA-Z0-9]+;)*';
    // Fewer than three words would match common words anywhere in the page.
    const minimum = Math.min(3, words.length);
    for (let count = words.length; count >= minimum; count--) {
        const match = new RegExp(words.slice(0, count).map(escape).join(gap)).exec(source);
        if (match) {
            return source.slice(0, match.index).split('\n').length - 1;
        }
    }
    return undefined;
}

/** The zero-based line of the first src or href attribute naming the given path. */
function findSourceLine(source: string, path: string): number | undefined {
    for (const quote of ['"', "'"]) {
        const index = source.indexOf(`${quote}${path}${quote}`);
        if (index !== -1) {
            return source.slice(0, index).split('\n').length - 1;
        }
    }
    return undefined;
}
