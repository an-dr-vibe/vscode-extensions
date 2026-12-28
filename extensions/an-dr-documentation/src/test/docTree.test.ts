import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildBreadcrumbs,
    buildNavTree,
    extractTitleFromMarkdown,
    flattenNavPages,
    pickDefaultPage,
    resolveRelativeDocLink,
} from '../docTree';
import { DocPageInfo } from '../types';

function makePage(relativePath: string, title: string): DocPageInfo {
    const parts = relativePath.split('/');
    const fileName = parts[parts.length - 1];
    const folder = parts.slice(0, -1).join('/');
    return {
        relativePath,
        fsPath: `/workspace/${relativePath}`,
        title,
        folder,
        fileName,
    };
}

test('extractTitleFromMarkdown prefers frontmatter title, then H1, ignoring fenced code blocks', () => {
    const withFrontmatter = '---\ntitle: "Custom Guide"\n---\n# Ignored H1\n';
    assert.equal(extractTitleFromMarkdown(withFrontmatter, 'guide.md'), 'Custom Guide');

    const withCodeFence = '```bash\n# Not a heading\n```\n\n# Real Title\n';
    assert.equal(extractTitleFromMarkdown(withCodeFence, 'guide.md'), 'Real Title');

    const noHeading = 'Just a paragraph with no heading.\n';
    assert.equal(extractTitleFromMarkdown(noHeading, 'getting-started.md'), 'Getting Started');
});

test('buildNavTree places docs folder and index/README pages first', () => {
    const pages = [
        makePage('notes/zebra.md', 'Zebra'),
        makePage('docs/guide.md', 'Guide'),
        makePage('docs/index.md', 'Docs Home'),
        makePage('README.md', 'Project README'),
    ];
    const tree = buildNavTree(pages, { 'docs/guide.md': 2 });
    const ordered = flattenNavPages(tree).map((p) => p.relativePath);

    assert.deepEqual(ordered, [
        'README.md',
        'docs/index.md',
        'docs/guide.md',
        'notes/zebra.md',
    ]);
});

test('pickDefaultPage prioritizes docs/index.md then README.md', () => {
    const withDocsIndex = [
        makePage('README.md', 'README'),
        makePage('docs/index.md', 'Docs'),
    ];
    assert.equal(pickDefaultPage(withDocsIndex)?.relativePath, 'docs/index.md');

    const withReadmeOnly = [
        makePage('guide.md', 'Guide'),
        makePage('README.md', 'README'),
    ];
    assert.equal(pickDefaultPage(withReadmeOnly)?.relativePath, 'README.md');
});

test('resolveRelativeDocLink resolves relative paths and anchors safely', () => {
    assert.deepEqual(
        resolveRelativeDocLink('docs/guide/intro.md', '../arch/overview.md#components'),
        { relativePath: 'docs/arch/overview.md', anchor: 'components' }
    );
    assert.deepEqual(
        resolveRelativeDocLink('docs/index.md', '#getting-started'),
        { relativePath: 'docs/index.md', anchor: 'getting-started' }
    );
    assert.equal(resolveRelativeDocLink('docs/index.md', '../../outside.md'), null);
    assert.equal(resolveRelativeDocLink('docs/index.md', 'https://example.com/a.md'), null);
    assert.equal(resolveRelativeDocLink('docs/index.md', './diagram.png'), null);
});

test('buildBreadcrumbs marks only the final file segment', () => {
    assert.deepEqual(buildBreadcrumbs('docs/arch/overview.md'), [
        { label: 'docs', isFile: false },
        { label: 'arch', isFile: false },
        { label: 'overview.md', isFile: true },
    ]);
});
