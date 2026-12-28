import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';
import {
    CommentStore,
    formatCommentsMarkdown,
    MalformedCommentsFileError,
    refineSourceLine,
} from '../commentStore';

function createTempWorkspace(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'an-dr-doc-test-'));
}

test('CommentStore persists text and image comments to JSON and Markdown export', () => {
    const root = createTempWorkspace();
    try {
        const store = new CommentStore(root);
        const textComment = store.addComment({
            file: 'docs/overview.md',
            target: {
                type: 'text',
                selectedText: 'eventual consistency',
                contextBefore: 'uses',
                contextAfter: 'across replicas',
                heading: 'Architecture',
                headingId: 'architecture',
                sourceLine: 14,
            },
            body: 'Explain the consistency window.',
        });

        const imgComment = store.addComment({
            file: 'docs/overview.md',
            target: {
                type: 'image',
                imageSrc: 'images/flow.png',
                imageAlt: 'Data flow',
                heading: 'Architecture',
                headingId: 'architecture',
                sourceLine: 22,
            },
            body: 'Arrow between worker and queue is backwards.',
        });

        assert.equal(fs.existsSync(store.jsonPath), true);
        assert.equal(fs.existsSync(store.markdownPath), true);
        assert.equal(
            path.relative(root, store.jsonPath).replace(/\\/g, '/'),
            '.vscode/an-dr-documentation/comments.json'
        );
        assert.equal(
            path.relative(root, store.markdownPath).replace(/\\/g, '/'),
            '.vscode/an-dr-documentation/comments-export.md'
        );

        const mdContent = fs.readFileSync(store.markdownPath, 'utf8');
        assert.match(mdContent, /Open: \*\*2\*\*/);
        assert.match(mdContent, /> eventual consistency/);
        assert.match(mdContent, /`images\/flow\.png`/);

        // Toggle resolve and edit
        store.toggleResolve(textComment.id);
        store.editComment(imgComment.id, 'Updated image note.');

        // Reload in a fresh store instance
        const reloaded = new CommentStore(root);
        const loaded = reloaded.load();
        assert.equal(loaded.length, 2);
        assert.equal(loaded.find((c) => c.id === textComment.id)?.status, 'resolved');
        assert.equal(loaded.find((c) => c.id === imgComment.id)?.body, 'Updated image note.');

        // Delete
        reloaded.deleteComment(textComment.id);
        assert.equal(reloaded.getAllComments().length, 1);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test('CommentStore refuses to overwrite malformed comments.json', () => {
    const root = createTempWorkspace();
    try {
        const store = new CommentStore(root);
        fs.mkdirSync(store.storageDir, { recursive: true });
        fs.writeFileSync(store.jsonPath, '{ broken json', 'utf8');

        assert.throws(() => store.load(), MalformedCommentsFileError);
        assert.throws(
            () =>
                store.addComment({
                    file: 'README.md',
                    target: {
                        type: 'text',
                        selectedText: 'hello',
                        contextBefore: '',
                        contextAfter: '',
                        heading: null,
                        headingId: null,
                        sourceLine: 1,
                    },
                    body: 'Should not overwrite',
                }),
            MalformedCommentsFileError
        );
        assert.equal(fs.readFileSync(store.jsonPath, 'utf8'), '{ broken json');
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test('refineSourceLine locates exact text or image line near block hint', () => {
    const md = [
        '# Title',
        '',
        'First line of paragraph.',
        'Second line with target phrase here.',
        'Third line.',
        '',
        '![Diagram](img/arch.png)',
    ].join('\n');

    assert.equal(
        refineSourceLine(md, {
            type: 'text',
            selectedText: 'target phrase',
            contextBefore: '',
            contextAfter: '',
            heading: 'Title',
            headingId: 'title',
            sourceLine: 3,
        }),
        4
    );

    assert.equal(
        refineSourceLine(md, {
            type: 'image',
            imageSrc: 'img/arch.png',
            imageAlt: 'Diagram',
            heading: 'Title',
            headingId: 'title',
            sourceLine: 7,
        }),
        7
    );
});

test('formatCommentsMarkdown handles empty comments cleanly', () => {
    const md = formatCommentsMarkdown({
        schemaVersion: 1,
        updatedAt: '2026-12-28T00:00:00.000Z',
        comments: [],
    });
    assert.match(md, /Open: \*\*0\*\*/);
    assert.match(md, /No documentation comments recorded/);
});
