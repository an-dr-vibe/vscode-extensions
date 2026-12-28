import assert from 'node:assert/strict';
import test from 'node:test';
import { renderMarkdownDocument, slugifyHeading } from '../markdownRenderer';

test('slugifyHeading produces stable URL-safe slugs', () => {
    assert.equal(slugifyHeading('Getting Started!'), 'getting-started');
    assert.equal(slugifyHeading('API v2 / Overview'), 'api-v2-overview');
});

test('renderMarkdownDocument extracts TOC headings with deduplicated IDs and source lines', () => {
    const md = [
        '---',
        'title: Sample',
        '---',
        '# Title',
        '',
        '## Overview',
        '',
        'Paragraph text.',
        '',
        '## Overview',
    ].join('\n');

    const result = renderMarkdownDocument(md, {
        relativePath: 'docs/sample.md',
        resolveImageUri: (src) => `webview://${src}`,
    });

    assert.equal(result.headings.length, 2);
    assert.equal(result.headings[0].id, 'overview');
    assert.equal(result.headings[0].sourceLine, 6);
    assert.equal(result.headings[1].id, 'overview-2');
    assert.equal(result.headings[1].sourceLine, 10);
    assert.match(result.html, /data-source-line="8"/);
});

test('renderMarkdownDocument rewrites internal links, external links, and images for commenting', () => {
    const md = [
        'See [Setup](../setup.md#step-1) and [Web](https://example.com).',
        '',
        '![System Diagram](images/system.png)',
    ].join('\n');

    const result = renderMarkdownDocument(md, {
        relativePath: 'docs/guide/intro.md',
        resolveImageUri: (src) => `vscode-webview://host/${src}`,
    });

    assert.match(result.html, /data-doc-path="docs\/setup\.md"/);
    assert.match(result.html, /data-anchor="step-1"/);
    assert.match(result.html, /data-external-href="https:\/\/example\.com"/);
    assert.match(result.html, /data-original-src="images\/system\.png"/);
    assert.match(result.html, /src="vscode-webview:\/\/host\/images\/system\.png"/);
    assert.match(result.html, /doc-image-comment-btn/);
});

test('renderMarkdownDocument transforms GitHub callouts and task lists', () => {
    const md = [
        '> [!WARNING] Watch out for cache invalidation.',
        '',
        '- [x] Done item',
        '- [ ] Open item',
    ].join('\n');

    const result = renderMarkdownDocument(md, {
        relativePath: 'docs/notes.md',
        resolveImageUri: (src) => src,
    });

    assert.match(result.html, /doc-callout-warning/);
    assert.match(result.html, /doc-task-checkbox" disabled checked/);
    assert.match(result.html, /doc-task-checkbox" disabled \/>/);
});
