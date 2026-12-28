import * as path from 'path';
import { DocNavFolder, DocNavNode, DocPageInfo } from './types';

export function toPosixPath(filePath: string): string {
    return filePath.replace(/\\/g, '/');
}

/**
 * Extracts a display title from Markdown content:
 * 1. Optional YAML frontmatter `title: ...`
 * 2. First level-1 heading (`# Title`) outside fenced code blocks
 * 3. Humanized file basename fallback
 */
export function extractTitleFromMarkdown(content: string, fileName: string): string {
    const lines = content.split(/\r?\n/);
    let index = 0;

    // Parse optional YAML frontmatter
    if (lines.length > 0 && lines[0].trim() === '---') {
        index = 1;
        while (index < lines.length && lines[index].trim() !== '---') {
            const match = lines[index].match(/^\s*title\s*:\s*(.+?)\s*$/i);
            if (match) {
                const raw = match[1].replace(/^['"]|['"]$/g, '').trim();
                if (raw.length > 0) {
                    return raw;
                }
            }
            index++;
        }
        if (index < lines.length && lines[index].trim() === '---') {
            index++;
        }
    }

    let inFence = false;
    let fenceChar = '';
    for (let i = index; i < lines.length; i++) {
        const line = lines[i];
        const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
        if (fenceMatch) {
            const char = fenceMatch[1][0];
            if (!inFence) {
                inFence = true;
                fenceChar = char;
            } else if (char === fenceChar) {
                inFence = false;
            }
            continue;
        }
        if (inFence) {
            continue;
        }

        const headingMatch = line.match(/^\s*#\s+(.+?)\s*#*\s*$/);
        if (headingMatch) {
            const cleaned = headingMatch[1]
                .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
                .replace(/[`*_~]/g, '')
                .trim();
            if (cleaned.length > 0) {
                return cleaned;
            }
        }
    }

    return humanizeFileName(fileName);
}

export function humanizeFileName(fileName: string): string {
    const base = fileName.replace(/\.(md|markdown)$/i, '');
    if (base.toLowerCase() === 'readme') {
        return 'README';
    }
    if (base.toLowerCase() === 'index') {
        return 'Index';
    }
    return base
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function isIndexFile(fileName: string): boolean {
    const lower = fileName.toLowerCase();
    return lower === 'index.md' || lower === 'index.markdown';
}

function isIndexLike(fileName: string): number {
    const lower = fileName.toLowerCase();
    if (lower === 'index.md' || lower === 'index.markdown') {
        return 0;
    }
    if (lower === 'readme.md' || lower === 'readme.markdown') {
        return 1;
    }
    return 2;
}

/**
 * Builds a file-based navigation tree with documentation-friendly sorting:
 * - Index/README pages appear first in their folder.
 * - A top-level `docs` folder appears before other folders.
 * - Remaining folders and pages are sorted alphabetically.
 */
export function buildNavTree(
    pages: DocPageInfo[],
    openCommentCounts: Record<string, number>
): DocNavNode[] {
    const rootChildren: DocNavNode[] = [];
    const folderMap = new Map<string, DocNavFolder>();

    const ensureFolder = (folderPath: string): DocNavFolder => {
        const existing = folderMap.get(folderPath);
        if (existing) {
            return existing;
        }
        const parts = folderPath.split('/');
        const name = parts[parts.length - 1];
        const folder: DocNavFolder = {
            kind: 'folder',
            name,
            relativePath: folderPath,
            children: [],
        };
        folderMap.set(folderPath, folder);

        if (parts.length === 1) {
            rootChildren.push(folder);
        } else {
            const parentPath = parts.slice(0, -1).join('/');
            const parent = ensureFolder(parentPath);
            parent.children.push(folder);
        }
        return folder;
    };

    for (const page of pages) {
        const openCommentCount = openCommentCounts[page.relativePath] ?? 0;
        if (!page.folder) {
            rootChildren.push({
                kind: 'page',
                page,
                openCommentCount,
            });
        } else {
            const folder = ensureFolder(page.folder);
            if (isIndexFile(page.fileName) && !folder.indexPage) {
                folder.indexPage = page;
                folder.openCommentCount = openCommentCount;
            } else {
                folder.children.push({
                    kind: 'page',
                    page,
                    openCommentCount,
                });
            }
        }
    }

    const sortNodes = (nodes: DocNavNode[], isRoot: boolean): void => {
        nodes.sort((a, b) => {
            // Index/README pages stay at top of their folder
            if (a.kind === 'page' && b.kind === 'page') {
                const rankDiff = isIndexLike(a.page.fileName) - isIndexLike(b.page.fileName);
                if (rankDiff !== 0) {
                    return rankDiff;
                }
                return a.page.title.localeCompare(b.page.title, undefined, { sensitivity: 'base' });
            }
            if (a.kind === 'page' && b.kind === 'folder') {
                return isIndexLike(a.page.fileName) < 2 ? -1 : 1;
            }
            if (a.kind === 'folder' && b.kind === 'page') {
                return isIndexLike(b.page.fileName) < 2 ? 1 : -1;
            }
            // Both folders
            if (a.kind === 'folder' && b.kind === 'folder') {
                if (isRoot) {
                    const aDocs = a.name.toLowerCase() === 'docs' ? 0 : 1;
                    const bDocs = b.name.toLowerCase() === 'docs' ? 0 : 1;
                    if (aDocs !== bDocs) {
                        return aDocs - bDocs;
                    }
                }
                return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
            }
            return 0;
        });

        for (const node of nodes) {
            if (node.kind === 'folder') {
                sortNodes(node.children, false);
            }
        }
    };

    sortNodes(rootChildren, true);
    return rootChildren;
}

export function flattenNavPages(nodes: DocNavNode[]): DocPageInfo[] {
    const result: DocPageInfo[] = [];
    const walk = (list: DocNavNode[]) => {
        for (const node of list) {
            if (node.kind === 'page') {
                result.push(node.page);
            } else {
                if (node.indexPage) {
                    result.push(node.indexPage);
                }
                walk(node.children);
            }
        }
    };
    walk(nodes);
    return result;
}

export function pickDefaultPage(pages: DocPageInfo[]): DocPageInfo | null {
    if (pages.length === 0) {
        return null;
    }
    const preferred = [
        'docs/index.md',
        'docs/readme.md',
        'readme.md',
        'index.md',
    ];
    for (const target of preferred) {
        const found = pages.find((p) => p.relativePath.toLowerCase() === target);
        if (found) {
            return found;
        }
    }
    return pages[0];
}

export interface ResolvedDocLink {
    relativePath: string;
    anchor?: string;
}

/**
 * Resolves a relative Markdown link (e.g. "../guide/setup.md#install") against the current page.
 * Returns null if the link escapes the workspace root or is not a Markdown file link.
 */
export function resolveRelativeDocLink(
    currentRelativePath: string,
    href: string
): ResolvedDocLink | null {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) {
        return null;
    }

    const hashIdx = href.indexOf('#');
    const rawPath = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
    const anchor = hashIdx >= 0 ? decodeURIComponent(href.slice(hashIdx + 1)) : undefined;

    if (!rawPath) {
        return { relativePath: currentRelativePath, anchor };
    }

    // Strip query string if any
    const cleanPath = rawPath.split('?')[0];
    if (!/\.(md|markdown)$/i.test(cleanPath)) {
        return null;
    }

    const decodedPath = safeDecodeUriComponent(cleanPath);
    const currentDir = path.posix.dirname(toPosixPath(currentRelativePath));
    const joined = decodedPath.startsWith('/')
        ? decodedPath.replace(/^\/+/, '')
        : path.posix.normalize(path.posix.join(currentDir === '.' ? '' : currentDir, decodedPath));

    if (joined.startsWith('..') || joined.startsWith('/')) {
        return null;
    }

    return { relativePath: joined, anchor };
}

function safeDecodeUriComponent(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

export function buildBreadcrumbs(relativePath: string): Array<{ label: string; isFile: boolean }> {
    const parts = toPosixPath(relativePath).split('/').filter(Boolean);
    return parts.map((part, idx) => ({
        label: part,
        isFile: idx === parts.length - 1,
    }));
}
