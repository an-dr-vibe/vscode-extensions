import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
    CommentStore,
    COMMENTS_JSON_FILENAME,
    COMMENTS_SUBDIR,
    MalformedCommentsFileError,
    refineSourceLine,
} from './commentStore';
import {
    buildNavTree,
    extractTitleFromMarkdown,
    pickDefaultPage,
    toPosixPath,
} from './docTree';
import { NavigationHistory } from './navigationHistory';
import {
    CommentTreeNode,
    DocCommentsTreeProvider,
    DocPagesTreeProvider,
} from './sidebarProviders';
import {
    CreateCommentPayload,
    DocComment,
    DocNavNode,
    DocPageInfo,
    DocTheme,
} from './types';
import { DocViewerPanel } from './viewerPanel';

const CONFIG_SECTION = 'anDrDocumentation';

class DocumentationController implements vscode.Disposable {
    private readonly disposables: vscode.Disposable[] = [];
    private readonly pagesProvider = new DocPagesTreeProvider();
    private readonly commentsProvider = new DocCommentsTreeProvider();
    private readonly commentStore: CommentStore;
    private readonly viewer: DocViewerPanel;
    private readonly history = new NavigationHistory();

    private pages: DocPageInfo[] = [];
    private navTree: DocNavNode[] = [];
    private currentRelativePath: string | null = null;

    constructor(
        private readonly workspaceFolder: vscode.WorkspaceFolder,
        extensionUri: vscode.Uri
    ) {
        this.commentStore = new CommentStore(workspaceFolder.uri.fsPath);
        this.viewer = new DocViewerPanel(workspaceFolder.uri.fsPath, extensionUri, {
            onNavigatePage: (relativePath, anchor) => {
                void this.openPage(relativePath, { anchor });
            },
            onNavigateBack: () => {
                void this.navigateBack();
            },
            onNavigateForward: () => {
                void this.navigateForward();
            },
            onOpenInEditor: (relativePath, line) => {
                void this.openSourceInEditor(relativePath, line);
            },
            onSetTheme: (theme) => {
                void vscode.workspace
                    .getConfiguration(CONFIG_SECTION)
                    .update('theme', theme, vscode.ConfigurationTarget.Global);
            },
            onCreateComment: (payload) => {
                this.handleCreateComment(payload);
            },
            onEditComment: (id, body) => {
                this.handleEditComment(id, body);
            },
            onToggleResolveComment: (id) => {
                this.handleToggleResolveComment(id);
            },
            onDeleteComment: (id) => {
                this.handleDeleteComment(id);
            },
            onOpenCommentsExport: () => {
                void this.openStorageFile(this.commentStore.markdownPath);
            },
            onOpenCommentsJson: () => {
                void this.openStorageFile(this.commentStore.jsonPath);
            },
            onReady: () => {
                this.pushViewerState({ preserveScroll: false });
            },
        });

        this.disposables.push(
            vscode.window.registerTreeDataProvider('anDrDocumentationPages', this.pagesProvider),
            vscode.window.registerTreeDataProvider('anDrDocumentationComments', this.commentsProvider)
        );

        this.setupWatchers();
    }

    async initialize(): Promise<void> {
        this.loadCommentsSafely();
        await this.refreshPages();
    }

    async refreshAll(preserveScroll = true): Promise<void> {
        this.loadCommentsSafely();
        await this.refreshPages();
        this.pushViewerState({ preserveScroll });
    }

    async openViewer(targetRelativePath?: string): Promise<void> {
        if (this.pages.length === 0) {
            await this.refreshPages();
        }

        let selectedPath = targetRelativePath;
        if (!selectedPath) {
            const activeUri = vscode.window.activeTextEditor?.document.uri;
            if (activeUri && activeUri.scheme === 'file' && /\.(md|markdown)$/i.test(activeUri.fsPath)) {
                const rel = toPosixPath(path.relative(this.workspaceFolder.uri.fsPath, activeUri.fsPath));
                if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
                    selectedPath = rel;
                }
            }
        }

        if (!selectedPath && this.currentRelativePath) {
            selectedPath = this.currentRelativePath;
        }

        if (!selectedPath) {
            const fallback = pickDefaultPage(this.pages);
            selectedPath = fallback?.relativePath;
        }

        await this.openPage(selectedPath ?? null);
    }

    async navigateBack(): Promise<void> {
        const target = this.history.back();
        if (target) {
            await this.openPage(target.relativePath, {
                anchor: target.anchor,
                recordHistory: false,
            });
        }
    }

    async navigateForward(): Promise<void> {
        const target = this.history.forward();
        if (target) {
            await this.openPage(target.relativePath, {
                anchor: target.anchor,
                recordHistory: false,
            });
        }
    }

    async openPage(
        relativePath: string | null,
        options?: {
            anchor?: string;
            focusCommentId?: string;
            preserveScroll?: boolean;
            recordHistory?: boolean;
        }
    ): Promise<void> {
        if (relativePath) {
            const normalized = toPosixPath(relativePath);
            const matched = this.pages.find(
                (p) => p.relativePath.toLowerCase() === normalized.toLowerCase()
            );
            if (matched) {
                this.currentRelativePath = matched.relativePath;
            } else {
                // Allow opening a markdown file even if it was just created before refresh
                const absPath = path.join(this.workspaceFolder.uri.fsPath, normalized);
                if (fs.existsSync(absPath)) {
                    await this.refreshPages();
                    const afterRefresh = this.pages.find(
                        (p) => p.relativePath.toLowerCase() === normalized.toLowerCase()
                    );
                    if (afterRefresh) {
                        this.currentRelativePath = afterRefresh.relativePath;
                    }
                } else {
                    void vscode.window.showWarningMessage(
                        `Documentation page not found: ${normalized}`
                    );
                    return;
                }
            }
            if (options?.recordHistory !== false && this.currentRelativePath) {
                this.history.push({
                    relativePath: this.currentRelativePath,
                    anchor: options?.anchor,
                });
            }
        } else {
            this.currentRelativePath = null;
        }

        this.viewer.show();
        this.pushViewerState({
            anchor: options?.anchor,
            focusCommentId: options?.focusCommentId,
            preserveScroll: options?.preserveScroll ?? false,
        });
    }

    async openSourceInEditor(relativePath?: string, line?: number): Promise<void> {
        const targetRel = relativePath ?? this.currentRelativePath;
        if (!targetRel) {
            void vscode.window.showInformationMessage('No documentation page is currently open.');
            return;
        }

        const absPath = path.join(this.workspaceFolder.uri.fsPath, targetRel);
        if (!fs.existsSync(absPath)) {
            void vscode.window.showWarningMessage(`File not found: ${targetRel}`);
            return;
        }

        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(absPath));
        const editor = await vscode.window.showTextDocument(doc, { preview: false });

        if (line && line >= 1) {
            const clampedLine = Math.min(line - 1, Math.max(0, doc.lineCount - 1));
            const pos = new vscode.Position(clampedLine, 0);
            editor.selection = new vscode.Selection(pos, pos);
            editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
    }

    async openStorageFile(filePath: string): Promise<void> {
        if (!fs.existsSync(filePath)) {
            void vscode.window.showInformationMessage(
                `No comments saved yet (${path.relative(this.workspaceFolder.uri.fsPath, filePath)}).`
            );
            return;
        }
        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
        await vscode.window.showTextDocument(doc, { preview: false });
    }

    handleToggleResolveComment(id: string): void {
        try {
            this.commentStore.toggleResolve(id);
            this.syncViewsAfterCommentChange();
        } catch (err) {
            this.reportStoreError(err);
        }
    }

    handleDeleteComment(id: string): void {
        try {
            this.commentStore.deleteComment(id);
            this.syncViewsAfterCommentChange();
        } catch (err) {
            this.reportStoreError(err);
        }
    }

    resolveRelativePathFromArg(arg: unknown): string | undefined {
        if (typeof arg === 'string') {
            return toPosixPath(arg);
        }
        if (arg instanceof vscode.Uri) {
            return toPosixPath(path.relative(this.workspaceFolder.uri.fsPath, arg.fsPath));
        }
        if (arg && typeof arg === 'object' && 'kind' in arg) {
            const node = arg as DocNavNode;
            if (node.kind === 'page') {
                return node.page.relativePath;
            }
            if (node.kind === 'folder' && node.indexPage) {
                return node.indexPage.relativePath;
            }
        }
        return undefined;
    }

    resolveCommentFromArg(arg: unknown): DocComment | undefined {
        if (arg && typeof arg === 'object') {
            if ('kind' in arg && (arg as CommentTreeNode).kind === 'comment') {
                return (arg as Extract<CommentTreeNode, { kind: 'comment' }>).comment;
            }
            if ('id' in arg && 'file' in arg && 'target' in arg) {
                return arg as DocComment;
            }
        }
        return undefined;
    }

    getCommentsExportPath(): string {
        return this.commentStore.markdownPath;
    }

    getCommentsJsonPath(): string {
        return this.commentStore.jsonPath;
    }

    dispose(): void {
        this.viewer.dispose();
        for (const d of this.disposables) {
            d.dispose();
        }
    }

    private handleCreateComment(payload: CreateCommentPayload): void {
        try {
            const absPath = path.join(this.workspaceFolder.uri.fsPath, payload.file);
            let target = payload.target;
            if (fs.existsSync(absPath)) {
                const rawMarkdown = fs.readFileSync(absPath, 'utf8');
                const refinedLine = refineSourceLine(rawMarkdown, target);
                target = { ...target, sourceLine: refinedLine };
            }
            const created = this.commentStore.addComment({
                file: payload.file,
                target,
                body: payload.body,
            });
            this.syncViewsAfterCommentChange(created.id);
        } catch (err) {
            this.reportStoreError(err);
        }
    }

    private handleEditComment(id: string, body: string): void {
        try {
            this.commentStore.editComment(id, body);
            this.syncViewsAfterCommentChange(id);
        } catch (err) {
            this.reportStoreError(err);
        }
    }

    private syncViewsAfterCommentChange(focusCommentId?: string): void {
        this.rebuildTreeAndSidebar();
        this.pushViewerState({ preserveScroll: true, focusCommentId });
    }

    private loadCommentsSafely(): void {
        try {
            this.commentStore.load();
        } catch (err) {
            this.reportStoreError(err);
        }
    }

    private reportStoreError(err: unknown): void {
        if (err instanceof MalformedCommentsFileError) {
            void vscode.window.showErrorMessage(
                `an-dr: Documentation could not parse ${COMMENTS_SUBDIR}/${COMMENTS_JSON_FILENAME}. Fix the JSON file manually; it will not be overwritten.`
            );
        } else {
            void vscode.window.showErrorMessage(`an-dr: Documentation error: ${String(err)}`);
        }
    }

    private async refreshPages(): Promise<void> {
        const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
        const includeGlobs = config.get<string[]>('include', ['**/*.md', '**/*.markdown']);
        const excludeGlobs = config.get<string[]>('exclude', [
            '**/node_modules/**',
            '**/.git/**',
            '**/.vscode/**',
            '**/.tmp-*/**',
            '**/.transparent-agent/**',
            '**/dist/**',
            '**/out/**',
            '**/build/**',
        ]);

        const excludePattern = excludeGlobs.length > 0 ? `{${excludeGlobs.join(',')}}` : undefined;
        const foundMap = new Map<string, vscode.Uri>();

        for (const pattern of includeGlobs) {
            const relPattern = new vscode.RelativePattern(this.workspaceFolder, pattern);
            const uris = await vscode.workspace.findFiles(relPattern, excludePattern);
            for (const uri of uris) {
                foundMap.set(uri.fsPath, uri);
            }
        }

        const pages: DocPageInfo[] = [];
        for (const uri of foundMap.values()) {
            const relPath = toPosixPath(path.relative(this.workspaceFolder.uri.fsPath, uri.fsPath));
            if (relPath.startsWith('..')) {
                continue;
            }
            const fileName = path.posix.basename(relPath);
            const dir = path.posix.dirname(relPath);
            const folder = dir === '.' ? '' : dir;
            let content = '';
            try {
                content = fs.readFileSync(uri.fsPath, 'utf8');
            } catch {
                content = '';
            }
            pages.push({
                relativePath: relPath,
                fsPath: uri.fsPath,
                title: extractTitleFromMarkdown(content, fileName),
                folder,
                fileName,
            });
        }

        this.pages = pages;
        this.history.prune(new Set(pages.map((p) => p.relativePath.toLowerCase())));
        this.rebuildTreeAndSidebar();
    }

    private rebuildTreeAndSidebar(): void {
        const openCounts = this.commentStore.getOpenCommentCounts();
        this.navTree = buildNavTree(this.pages, openCounts);
        this.pagesProvider.update(this.navTree);

        const showResolved = vscode.workspace
            .getConfiguration(CONFIG_SECTION)
            .get<boolean>('showResolvedComments', true);
        this.commentsProvider.update(this.commentStore.getAllComments(), showResolved);
    }

    private pushViewerState(options?: {
        anchor?: string;
        focusCommentId?: string;
        preserveScroll?: boolean;
    }): void {
        if (!this.viewer.isOpen) {
            return;
        }
        const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
        const theme = config.get<DocTheme>('theme', 'vscode');
        const defaultShowCommentsSidebar = config.get<boolean>('showCommentsSidebar', true);

        const currentPage = this.currentRelativePath
            ? this.pages.find((p) => p.relativePath === this.currentRelativePath) ?? null
            : pickDefaultPage(this.pages);

        if (currentPage) {
            this.currentRelativePath = currentPage.relativePath;
            if (!this.history.current) {
                this.history.push({ relativePath: currentPage.relativePath });
            }
        }

        const pageComments = currentPage
            ? this.commentStore.getCommentsForFile(currentPage.relativePath)
            : [];

        this.viewer.renderState({
            theme,
            workspaceName: this.workspaceFolder.name,
            navTree: this.navTree,
            currentPage,
            pageComments,
            allCommentCounts: this.commentStore.getOpenCommentCounts(),
            canGoBack: this.history.canGoBack(),
            canGoForward: this.history.canGoForward(),
            defaultShowCommentsSidebar,
            anchor: options?.anchor,
            focusCommentId: options?.focusCommentId,
            preserveScroll: options?.preserveScroll,
        });
    }

    private setupWatchers(): void {
        const mdWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(this.workspaceFolder, '**/*.{md,markdown}')
        );
        const onDocFileChange = () => {
            void this.refreshPages().then(() => this.pushViewerState({ preserveScroll: true }));
        };
        mdWatcher.onDidChange(onDocFileChange);
        mdWatcher.onDidCreate(onDocFileChange);
        mdWatcher.onDidDelete(onDocFileChange);

        const commentsWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(
                this.workspaceFolder,
                toPosixPath(path.join(COMMENTS_SUBDIR, COMMENTS_JSON_FILENAME))
            )
        );
        const onCommentsFileChange = () => {
            this.loadCommentsSafely();
            this.rebuildTreeAndSidebar();
            this.pushViewerState({ preserveScroll: true });
        };
        commentsWatcher.onDidChange(onCommentsFileChange);
        commentsWatcher.onDidCreate(onCommentsFileChange);
        commentsWatcher.onDidDelete(onCommentsFileChange);

        const configListener = vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration(CONFIG_SECTION)) {
                void this.refreshAll(true);
            }
        });

        this.disposables.push(mdWatcher, commentsWatcher, configListener);
    }
}

export function activate(context: vscode.ExtensionContext): void {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        return;
    }

    const controller = new DocumentationController(workspaceFolder, context.extensionUri);
    context.subscriptions.push(controller);
    void controller.initialize();

    context.subscriptions.push(
        vscode.commands.registerCommand('an-dr-documentation.openViewer', () => {
            void controller.openViewer();
        }),
        vscode.commands.registerCommand('an-dr-documentation.openFileInViewer', (arg?: unknown) => {
            const rel = controller.resolveRelativePathFromArg(arg);
            void controller.openViewer(rel);
        }),
        vscode.commands.registerCommand('an-dr-documentation.openInEditor', (arg?: unknown) => {
            const rel = controller.resolveRelativePathFromArg(arg);
            void controller.openSourceInEditor(rel);
        }),
        vscode.commands.registerCommand('an-dr-documentation.refresh', () => {
            void controller.refreshAll(true);
        }),
        vscode.commands.registerCommand('an-dr-documentation.openCommentInViewer', (arg?: unknown) => {
            const comment = controller.resolveCommentFromArg(arg);
            if (comment) {
                void controller.openPage(comment.file, { focusCommentId: comment.id });
            }
        }),
        vscode.commands.registerCommand('an-dr-documentation.openCommentInEditor', (arg?: unknown) => {
            const comment = controller.resolveCommentFromArg(arg);
            if (comment) {
                void controller.openSourceInEditor(comment.file, comment.target.sourceLine ?? undefined);
            }
        }),
        vscode.commands.registerCommand('an-dr-documentation.toggleResolveComment', (arg?: unknown) => {
            const comment = controller.resolveCommentFromArg(arg);
            if (comment) {
                controller.handleToggleResolveComment(comment.id);
            }
        }),
        vscode.commands.registerCommand('an-dr-documentation.deleteComment', (arg?: unknown) => {
            const comment = controller.resolveCommentFromArg(arg);
            if (comment) {
                controller.handleDeleteComment(comment.id);
            }
        }),
        vscode.commands.registerCommand('an-dr-documentation.openCommentsExport', () => {
            void controller.openStorageFile(controller.getCommentsExportPath());
        }),
        vscode.commands.registerCommand('an-dr-documentation.openCommentsJson', () => {
            void controller.openStorageFile(controller.getCommentsJsonPath());
        }),
        vscode.commands.registerCommand('an-dr-documentation.navigateBack', () => {
            void controller.navigateBack();
        }),
        vscode.commands.registerCommand('an-dr-documentation.navigateForward', () => {
            void controller.navigateForward();
        })
    );
}

export function deactivate(): void {
    // Cleanup handled by context subscriptions.
}
