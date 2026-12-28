import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
    CommentsFileData,
    CommentTarget,
    CreateCommentPayload,
    DocComment,
} from './types';

export const COMMENTS_SUBDIR = path.join('.vscode', 'an-dr-documentation');
export const COMMENTS_JSON_FILENAME = 'comments.json';
export const COMMENTS_MD_FILENAME = 'comments-export.md';

export class MalformedCommentsFileError extends Error {
    constructor(public readonly filePath: string, cause: string) {
        super(`Malformed comments file at ${filePath}: ${cause}`);
        this.name = 'MalformedCommentsFileError';
    }
}

/**
 * Refines an approximate 1-based block source line by locating the exact
 * selected text or image path near that line in the raw Markdown source.
 */
export function refineSourceLine(markdownContent: string, target: CommentTarget): number | null {
    const lines = markdownContent.split(/\r?\n/);
    const hintLine = target.sourceLine;
    const needle = target.type === 'image'
        ? target.imageSrc.trim()
        : target.selectedText.split(/\r?\n/)[0].trim();

    if (!needle) {
        return hintLine;
    }

    // Search in a window around the block hint first
    if (hintLine !== null && hintLine >= 1 && hintLine <= lines.length) {
        const start = Math.max(0, hintLine - 2);
        const end = Math.min(lines.length - 1, hintLine + 25);
        for (let i = start; i <= end; i++) {
            if (lines[i].includes(needle)) {
                return i + 1;
            }
        }
    }

    // Fallback: search the full document
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(needle)) {
            return i + 1;
        }
    }

    return hintLine;
}

/**
 * Formats the structured comments data into a human-readable Markdown document
 * saved as `.vscode/an-dr-documentation/comments-export.md`.
 */
export function formatCommentsMarkdown(data: CommentsFileData): string {
    const openCount = data.comments.filter((c) => c.status === 'open').length;
    const resolvedCount = data.comments.filter((c) => c.status === 'resolved').length;

    const lines: string[] = [
        '# Documentation Comments',
        '',
        `Open: **${openCount}** | Resolved: **${resolvedCount}** | Updated: \`${data.updatedAt}\``,
        '',
    ];

    if (data.comments.length === 0) {
        lines.push('_No documentation comments recorded._', '');
        return lines.join('\n');
    }

    const byFile = new Map<string, DocComment[]>();
    for (const comment of data.comments) {
        const list = byFile.get(comment.file) ?? [];
        list.push(comment);
        byFile.set(comment.file, list);
    }

    const sortedFiles = Array.from(byFile.keys()).sort((a, b) => a.localeCompare(b));

    for (const file of sortedFiles) {
        const fileComments = (byFile.get(file) ?? []).slice().sort((a, b) => {
            const lineDiff = (a.target.sourceLine ?? Number.MAX_SAFE_INTEGER) -
                (b.target.sourceLine ?? Number.MAX_SAFE_INTEGER);
            if (lineDiff !== 0) {
                return lineDiff;
            }
            return a.createdAt.localeCompare(b.createdAt);
        });

        lines.push(`## \`${file}\``, '');

        for (const comment of fileComments) {
            const checkbox = comment.status === 'resolved' ? '[x]' : '[ ]';
            const statusLabel = comment.status === 'resolved' ? 'Resolved' : 'Open';
            const locParts: string[] = [];
            if (comment.target.sourceLine !== null) {
                locParts.push(`Line ${comment.target.sourceLine}`);
            }
            if (comment.target.heading) {
                locParts.push(`Section: ${comment.target.heading}`);
            }
            const location = locParts.length > 0 ? ` — ${locParts.join(', ')}` : '';

            lines.push(`### ${checkbox} ${statusLabel}${location}`);
            lines.push('');

            if (comment.target.type === 'image') {
                const altText = comment.target.imageAlt ? ` (alt: "${comment.target.imageAlt}")` : '';
                lines.push(`- **Image:** \`${comment.target.imageSrc}\`${altText}`);
            } else {
                const quoted = comment.target.selectedText
                    .split(/\r?\n/)
                    .map((l) => `> ${l}`)
                    .join('\n');
                lines.push('**Selected text:**', '', quoted);
            }

            lines.push('', '**Comment:**', '', comment.body.trim(), '');
            lines.push(`<sub>ID: \`${comment.id}\` · Created: ${comment.createdAt}</sub>`, '');
        }
    }

    return lines.join('\n');
}

export class CommentStore {
    private data: CommentsFileData = {
        schemaVersion: 1,
        updatedAt: new Date().toISOString(),
        comments: [],
    };
    private hasMalformedFile = false;

    constructor(private readonly workspaceRoot: string) {}

    get storageDir(): string {
        return path.join(this.workspaceRoot, COMMENTS_SUBDIR);
    }

    get jsonPath(): string {
        return path.join(this.storageDir, COMMENTS_JSON_FILENAME);
    }

    get markdownPath(): string {
        return path.join(this.storageDir, COMMENTS_MD_FILENAME);
    }

    get isMalformed(): boolean {
        return this.hasMalformedFile;
    }

    getAllComments(): DocComment[] {
        return this.data.comments.slice();
    }

    getCommentsForFile(relativePath: string): DocComment[] {
        return this.data.comments.filter((c) => c.file === relativePath);
    }

    getOpenCommentCounts(): Record<string, number> {
        const counts: Record<string, number> = {};
        for (const comment of this.data.comments) {
            if (comment.status === 'open') {
                counts[comment.file] = (counts[comment.file] ?? 0) + 1;
            }
        }
        return counts;
    }

    /**
     * Loads comments from `.vscode/an-dr-documentation/comments.json`.
     * Throws `MalformedCommentsFileError` without modifying the file if JSON is invalid.
     */
    load(): DocComment[] {
        if (!fs.existsSync(this.jsonPath)) {
            this.hasMalformedFile = false;
            this.data = {
                schemaVersion: 1,
                updatedAt: new Date().toISOString(),
                comments: [],
            };
            return this.getAllComments();
        }

        let raw: string;
        try {
            raw = fs.readFileSync(this.jsonPath, 'utf8');
        } catch (err) {
            throw new MalformedCommentsFileError(this.jsonPath, String(err));
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch (err) {
            this.hasMalformedFile = true;
            throw new MalformedCommentsFileError(
                this.jsonPath,
                err instanceof Error ? err.message : String(err)
            );
        }

        if (
            typeof parsed !== 'object' ||
            parsed === null ||
            !Array.isArray((parsed as { comments?: unknown }).comments)
        ) {
            this.hasMalformedFile = true;
            throw new MalformedCommentsFileError(
                this.jsonPath,
                'Expected an object with a "comments" array.'
            );
        }

        const obj = parsed as { updatedAt?: unknown; comments: DocComment[] };
        this.hasMalformedFile = false;
        this.data = {
            schemaVersion: 1,
            updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
            comments: obj.comments,
        };
        return this.getAllComments();
    }

    addComment(payload: CreateCommentPayload): DocComment {
        this.assertWritable();
        const now = new Date().toISOString();
        const comment: DocComment = {
            id: `cmt-${crypto.randomBytes(4).toString('hex')}`,
            file: payload.file,
            status: 'open',
            target: payload.target,
            body: payload.body.trim(),
            createdAt: now,
            updatedAt: now,
        };
        this.data.comments.push(comment);
        this.persist(now);
        return comment;
    }

    editComment(id: string, body: string): DocComment | undefined {
        this.assertWritable();
        const target = this.data.comments.find((c) => c.id === id);
        if (!target) {
            return undefined;
        }
        const now = new Date().toISOString();
        target.body = body.trim();
        target.updatedAt = now;
        this.persist(now);
        return target;
    }

    toggleResolve(id: string): DocComment | undefined {
        this.assertWritable();
        const target = this.data.comments.find((c) => c.id === id);
        if (!target) {
            return undefined;
        }
        const now = new Date().toISOString();
        target.status = target.status === 'open' ? 'resolved' : 'open';
        target.updatedAt = now;
        this.persist(now);
        return target;
    }

    deleteComment(id: string): boolean {
        this.assertWritable();
        const before = this.data.comments.length;
        this.data.comments = this.data.comments.filter((c) => c.id !== id);
        if (this.data.comments.length === before) {
            return false;
        }
        this.persist(new Date().toISOString());
        return true;
    }

    private assertWritable(): void {
        if (this.hasMalformedFile) {
            throw new MalformedCommentsFileError(
                this.jsonPath,
                'Refusing to overwrite malformed comments.json; fix it manually first.'
            );
        }
    }

    private persist(now: string): void {
        this.data.updatedAt = now;
        fs.mkdirSync(this.storageDir, { recursive: true });
        fs.writeFileSync(this.jsonPath, JSON.stringify(this.data, null, 2) + '\n', 'utf8');
        fs.writeFileSync(this.markdownPath, formatCommentsMarkdown(this.data), 'utf8');
    }
}
