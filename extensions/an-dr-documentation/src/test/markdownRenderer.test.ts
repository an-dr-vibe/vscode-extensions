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

test('renderMarkdownDocument renders safe HTML blocks and sanitizes scripts', () => {
    const md = [
        '<div align="center">',
        '',
        'Centered text',
        '',
        '</div>',
        '',
        '<img src="assets/logo.png" width="120" onclick="alert(1)" />',
        '<script>alert("xss")</script>',
    ].join('\n');

    const result = renderMarkdownDocument(md, {
        relativePath: 'README.md',
        resolveImageUri: (src) => `vscode-webview://host/${src}`,
    });

    assert.match(result.html, /<div align="center">/);
    assert.match(result.html, /<\/div>/);
    assert.match(result.html, /src="vscode-webview:\/\/host\/assets\/logo\.png"/);
    assert.doesNotMatch(result.html, /<script/i);
    assert.doesNotMatch(result.html, /onclick=/i);
});

test('renderMarkdownDocument turns mermaid fences into diagram containers', () => {
    const md = [
        '```mermaid',
        'flowchart LR',
        '  A --> B',
        '```',
    ].join('\n');

    const result = renderMarkdownDocument(md, {
        relativePath: 'docs/arch.md',
        resolveImageUri: (src) => src,
    });

    assert.match(result.html, /class="doc-mermaid-frame"/);
    assert.match(result.html, /data-mermaid-source="flowchart LR/);
    assert.match(result.html, /data-source-line="1"/);
});

test('renderMarkdownDocument syntax-highlights fenced code blocks with highlight.js', () => {
    const md = [
        '```rust',
        'fn main() {',
        '    println!("hello");',
        '}',
        '```',
        '',
        '```unknownlang',
        'plain <text>',
        '```',
    ].join('\n');

    const result = renderMarkdownDocument(md, {
        relativePath: 'docs/code.md',
        resolveImageUri: (src) => src,
    });

    assert.match(result.html, /class="hljs" data-lang="rust"/);
    assert.match(result.html, /hljs-keyword/);
    assert.match(result.html, /hljs-string/);
    assert.match(result.html, /data-source-line="1"/);
    assert.match(result.html, /plain &lt;text&gt;/);
});
