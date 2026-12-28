import * as vscode from 'vscode';
import { DocComment, DocNavNode, DocPageInfo } from './types';

export class DocPagesTreeProvider implements vscode.TreeDataProvider<DocNavNode> {
    private readonly onDidChangeTreeDataEmitter = new vscode.EventEmitter<DocNavNode | undefined>();
    readonly onDidChangeTreeData = this.onDidChangeTreeDataEmitter.event;

    private nodes: DocNavNode[] = [];

    update(nodes: DocNavNode[]): void {
        this.nodes = nodes;
        this.onDidChangeTreeDataEmitter.fire(undefined);
    }

    getTreeItem(element: DocNavNode): vscode.TreeItem {
        if (element.kind === 'folder') {
            if (element.indexPage) {
                const { indexPage } = element;
                const openCount = element.openCommentCount ?? 0;
                const collapsible = element.children.length > 0
                    ? vscode.TreeItemCollapsibleState.Expanded
                    : vscode.TreeItemCollapsibleState.None;
                const item = new vscode.TreeItem(indexPage.title, collapsible);
                item.contextValue = 'docPage';
                item.iconPath = new vscode.ThemeIcon('book');
                const sourceLabel = `${element.name}/${indexPage.fileName}`;
                item.description = openCount > 0
                    ? `${sourceLabel} • ${openCount} comment${openCount === 1 ? '' : 's'}`
                    : sourceLabel;
                item.tooltip = `${indexPage.title}\nSource: ${indexPage.relativePath}`;
                item.resourceUri = vscode.Uri.file(indexPage.fsPath);
                item.command = {
                    command: 'an-dr-documentation.openFileInViewer',
                    title: 'Open in Documentation View',
                    arguments: [indexPage.relativePath],
                };
                return item;
            }

            const item = new vscode.TreeItem(
                element.name,
                vscode.TreeItemCollapsibleState.Expanded
            );
            item.contextValue = 'docFolder';
            item.iconPath = new vscode.ThemeIcon('folder');
            item.tooltip = element.relativePath;
            return item;
        }

        const { page, openCommentCount } = element;
        const item = new vscode.TreeItem(page.title, vscode.TreeItemCollapsibleState.None);
        item.contextValue = 'docPage';
        item.iconPath = new vscode.ThemeIcon('book');
        item.description = openCommentCount > 0
            ? `${page.fileName} • ${openCommentCount} comment${openCommentCount === 1 ? '' : 's'}`
            : page.fileName;
        item.tooltip = `${page.title}\nSource: ${page.relativePath}`;
        item.resourceUri = vscode.Uri.file(page.fsPath);
        item.command = {
            command: 'an-dr-documentation.openFileInViewer',
            title: 'Open in Documentation View',
            arguments: [page.relativePath],
        };
        return item;
    }

    getChildren(element?: DocNavNode): DocNavNode[] {
        if (!element) {
            return this.nodes;
        }
        return element.kind === 'folder' ? element.children : [];
    }

    getPageFromNode(node: DocNavNode | undefined): DocPageInfo | undefined {
        if (node && node.kind === 'page') {
            return node.page;
        }
        return undefined;
    }
}

export type CommentTreeNode =
    | { kind: 'file'; file: string; comments: DocComment[] }
    | { kind: 'comment'; comment: DocComment };

export class DocCommentsTreeProvider implements vscode.TreeDataProvider<CommentTreeNode> {
    private readonly onDidChangeTreeDataEmitter = new vscode.EventEmitter<CommentTreeNode | undefined>();
    readonly onDidChangeTreeData = this.onDidChangeTreeDataEmitter.event;

    private groups: Array<{ kind: 'file'; file: string; comments: DocComment[] }> = [];

    update(comments: DocComment[], showResolved: boolean): void {
        const filtered = showResolved
            ? comments
            : comments.filter((c) => c.status === 'open');

        const byFile = new Map<string, DocComment[]>();
        for (const comment of filtered) {
            const list = byFile.get(comment.file) ?? [];
            list.push(comment);
            byFile.set(comment.file, list);
        }

        this.groups = Array.from(byFile.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([file, list]) => ({
                kind: 'file' as const,
                file,
                comments: list.sort((a, b) => (a.target.sourceLine ?? 0) - (b.target.sourceLine ?? 0)),
            }));

        this.onDidChangeTreeDataEmitter.fire(undefined);
    }

    getTreeItem(element: CommentTreeNode): vscode.TreeItem {
        if (element.kind === 'file') {
            const openCount = element.comments.filter((c) => c.status === 'open').length;
            const item = new vscode.TreeItem(
                element.file,
                vscode.TreeItemCollapsibleState.Expanded
            );
            item.contextValue = 'docCommentFile';
            item.iconPath = new vscode.ThemeIcon('file-text');
            item.description = openCount > 0
                ? `${openCount} open`
                : `${element.comments.length} resolved`;
            return item;
        }

        const { comment } = element;
        const firstLine = comment.body.split(/\r?\n/)[0].trim();
        const label = firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;
        const item = new vscode.TreeItem(label || '(empty comment)', vscode.TreeItemCollapsibleState.None);
        item.contextValue = comment.status === 'open' ? 'docCommentOpen' : 'docCommentResolved';
        item.iconPath = new vscode.ThemeIcon(
            comment.status === 'open'
                ? (comment.target.type === 'image' ? 'file-media' : 'comment')
                : 'pass'
        );

        const lineSuffix = comment.target.sourceLine ? `L${comment.target.sourceLine}` : '';
        const targetPreview = comment.target.type === 'image'
            ? `Image: ${comment.target.imageAlt || comment.target.imageSrc}`
            : `"${truncate(comment.target.selectedText, 36)}"`;
        item.description = [lineSuffix, targetPreview].filter(Boolean).join(' • ');

        const tooltipParts = [
            `Status: ${comment.status}`,
            `File: ${comment.file}${comment.target.sourceLine ? `:${comment.target.sourceLine}` : ''}`,
            comment.target.heading ? `Section: ${comment.target.heading}` : '',
            comment.target.type === 'image'
                ? `Image: ${comment.target.imageSrc}`
                : `Selected: "${comment.target.selectedText}"`,
            '',
            comment.body,
        ].filter(Boolean);
        item.tooltip = tooltipParts.join('\n');

        item.command = {
            command: 'an-dr-documentation.openCommentInViewer',
            title: 'Open Comment in Documentation View',
            arguments: [comment],
        };
        return item;
    }

    getChildren(element?: CommentTreeNode): CommentTreeNode[] {
        if (!element) {
            return this.groups;
        }
        if (element.kind === 'file') {
            return element.comments.map((comment) => ({ kind: 'comment', comment }));
        }
        return [];
    }
}

function truncate(text: string, max: number): string {
    const singleLine = text.replace(/\s+/g, ' ').trim();
    return singleLine.length > max ? `${singleLine.slice(0, max - 3)}...` : singleLine;
}
