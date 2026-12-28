import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { buildBreadcrumbs, flattenNavPages, toPosixPath } from './docTree';
import { renderMarkdownDocument } from './markdownRenderer';
import {
    DocComment,
    DocNavNode,
    DocPageInfo,
    DocTheme,
    ExtensionToWebviewMessage,
    RenderedDocument,
    WebviewToExtensionMessage,
} from './types';
import { buildWebviewHtml } from './webviewHtml';

export interface ViewerCallbacks {
    onNavigatePage: (relativePath: string, anchor?: string) => void;
    onNavigateBack: () => void;
    onNavigateForward: () => void;
    onOpenInEditor: (relativePath: string, line?: number) => void;
    onSetTheme: (theme: DocTheme) => void;
    onCreateComment: (payload: Extract<WebviewToExtensionMessage, { type: 'createComment' }>['payload']) => void;
    onEditComment: (id: string, body: string) => void;
    onToggleResolveComment: (id: string) => void;
    onDeleteComment: (id: string) => void;
    onOpenCommentsExport: () => void;
    onOpenCommentsJson: () => void;
    onReady: () => void;
}

export class DocViewerPanel {
    private panel: vscode.WebviewPanel | undefined;
    private isReady = false;
    private pendingMessage: ExtensionToWebviewMessage | undefined;

    constructor(
        private readonly workspaceRoot: string,
        private readonly extensionUri: vscode.Uri,
        private readonly callbacks: ViewerCallbacks
    ) {}

    get isOpen(): boolean {
        return this.panel !== undefined;
    }

    show(): void {
        if (this.panel) {
            this.panel.reveal(vscode.ViewColumn.Active);
            return;
        }

        const mermaidDistDir = vscode.Uri.joinPath(
            this.extensionUri,
            'node_modules',
            'mermaid',
            'dist'
        );

        const panel = vscode.window.createWebviewPanel(
            'anDrDocumentation.viewer',
            'Documentation',
            vscode.ViewColumn.Active,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [
                    vscode.Uri.file(this.workspaceRoot),
                    mermaidDistDir,
                ],
            }
        );

        this.panel = panel;
        this.isReady = false;
        const mermaidScriptUri = panel.webview
            .asWebviewUri(vscode.Uri.joinPath(mermaidDistDir, 'mermaid.min.js'))
            .toString();
        panel.webview.html = buildWebviewHtml(panel.webview, mermaidScriptUri);

        panel.webview.onDidReceiveMessage((msg: WebviewToExtensionMessage) => {
            switch (msg.type) {
                case 'ready':
                    this.isReady = true;
                    if (this.pendingMessage) {
                        void panel.webview.postMessage(this.pendingMessage);
                        this.pendingMessage = undefined;
                    } else {
                        this.callbacks.onReady();
                    }
                    break;
                case 'navigatePage':
                    this.callbacks.onNavigatePage(msg.relativePath, msg.anchor);
                    break;
                case 'navigateBack':
                    this.callbacks.onNavigateBack();
                    break;
                case 'navigateForward':
                    this.callbacks.onNavigateForward();
                    break;
                case 'openExternal':
                    void vscode.env.openExternal(vscode.Uri.parse(msg.url));
                    break;
                case 'openInEditor':
                    this.callbacks.onOpenInEditor(msg.relativePath, msg.line);
                    break;
                case 'setTheme':
                    this.callbacks.onSetTheme(msg.theme);
                    break;
                case 'createComment':
                    this.callbacks.onCreateComment(msg.payload);
                    break;
                case 'editComment':
                    this.callbacks.onEditComment(msg.id, msg.body);
                    break;
                case 'toggleResolveComment':
                    this.callbacks.onToggleResolveComment(msg.id);
                    break;
                case 'deleteComment':
                    this.callbacks.onDeleteComment(msg.id);
                    break;
                case 'openCommentsExport':
                    this.callbacks.onOpenCommentsExport();
                    break;
                case 'openCommentsJson':
                    this.callbacks.onOpenCommentsJson();
                    break;
            }
        });

        panel.onDidDispose(() => {
            this.panel = undefined;
            this.isReady = false;
            this.pendingMessage = undefined;
        });
    }

    renderState(params: {
        theme: DocTheme;
        workspaceName: string;
        navTree: DocNavNode[];
        currentPage: DocPageInfo | null;
        pageComments: DocComment[];
        allCommentCounts: Record<string, number>;
        canGoBack: boolean;
        canGoForward: boolean;
        defaultShowCommentsSidebar: boolean;
        focusCommentId?: string;
        anchor?: string;
        preserveScroll?: boolean;
    }): void {
        if (!this.panel) {
            return;
        }

        const currentDoc = params.currentPage
            ? this.buildRenderedDocument(params.currentPage, params.navTree, this.panel.webview)
            : null;

        this.panel.title = currentDoc ? `Docs: ${currentDoc.page.title}` : 'Documentation';

        const message: ExtensionToWebviewMessage = {
            type: 'state',
            theme: params.theme,
            workspaceName: params.workspaceName,
            navTree: params.navTree,
            currentDoc,
            pageComments: params.pageComments,
            allCommentCounts: params.allCommentCounts,
            canGoBack: params.canGoBack,
            canGoForward: params.canGoForward,
            defaultShowCommentsSidebar: params.defaultShowCommentsSidebar,
            focusCommentId: params.focusCommentId,
            anchor: params.anchor,
            preserveScroll: params.preserveScroll,
        };

        if (this.isReady) {
            void this.panel.webview.postMessage(message);
        } else {
            this.pendingMessage = message;
        }
    }

    dispose(): void {
        this.panel?.dispose();
        this.panel = undefined;
    }

    private buildRenderedDocument(
        page: DocPageInfo,
        navTree: DocNavNode[],
        webview: vscode.Webview
    ): RenderedDocument {
        let markdown = '';
        try {
            markdown = fs.readFileSync(page.fsPath, 'utf8');
        } catch (err) {
            markdown = `# Unable to read document\n\nCould not read \`${page.relativePath}\`: ${String(err)}`;
        }

        const pageDir = path.dirname(page.fsPath);
        const { html, headings } = renderMarkdownDocument(markdown, {
            relativePath: page.relativePath,
            resolveImageUri: (originalSrc: string) => {
                if (/^(https?:|data:)/i.test(originalSrc)) {
                    return originalSrc;
                }
                const cleanSrc = originalSrc.split(/[?#]/)[0];
                const resolvedFsPath = cleanSrc.startsWith('/')
                    ? path.join(this.workspaceRoot, cleanSrc.slice(1))
                    : path.resolve(pageDir, cleanSrc);
                return webview.asWebviewUri(vscode.Uri.file(resolvedFsPath)).toString();
            },
        });

        const ordered = flattenNavPages(navTree);
        const idx = ordered.findIndex(
            (p) => toPosixPath(p.relativePath) === toPosixPath(page.relativePath)
        );
        const prevPage = idx > 0
            ? { relativePath: ordered[idx - 1].relativePath, title: ordered[idx - 1].title }
            : null;
        const nextPage = idx >= 0 && idx < ordered.length - 1
            ? { relativePath: ordered[idx + 1].relativePath, title: ordered[idx + 1].title }
            : null;

        return {
            page,
            html,
            headings,
            breadcrumbs: buildBreadcrumbs(page.relativePath),
            prevPage,
            nextPage,
        };
    }
}
