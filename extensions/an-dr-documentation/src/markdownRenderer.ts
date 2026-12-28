import hljs from 'highlight.js';
import MarkdownIt from 'markdown-it';
import { resolveRelativeDocLink } from './docTree';
import { TocHeading } from './types';

export interface RenderOptions {
    /** Workspace-relative POSIX path of the current Markdown document. */
    relativePath: string;
    /** Converts a relative image src (from Markdown) into a webview-loadable URI string. */
    resolveImageUri: (originalSrc: string) => string;
}

export interface RenderResult {
    html: string;
    headings: TocHeading[];
}

export function slugifyHeading(text: string): string {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'section';
}

function escapeHtmlAttr(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Strips leading YAML frontmatter so it is not rendered as a raw horizontal rule / paragraph.
 * Returns the stripped markdown and the number of leading lines removed so source line numbers stay exact.
 */
function stripFrontmatter(markdown: string): { body: string; lineOffset: number } {
    const lines = markdown.split(/\r?\n/);
    if (lines.length < 2 || lines[0].trim() !== '---') {
        return { body: markdown, lineOffset: 0 };
    }
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === '---') {
            return {
                body: lines.slice(i + 1).join('\n'),
                lineOffset: i + 1,
            };
        }
    }
    return { body: markdown, lineOffset: 0 };
}

/**
 * Renders a Markdown document to HTML with:
 * - Deterministic heading IDs & Table of Contents extraction
 * - 1-based `data-source-line` attributes on block elements and images
 * - Relative Markdown links rewritten to internal `data-doc-path` attributes
 * - Relative image sources resolved via `resolveImageUri` and wrapped for commenting
 * - GitHub-style alert callouts (`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`)
 * - Task list checkboxes (`- [ ]`, `- [x]`)
 */
export function renderMarkdownDocument(markdown: string, options: RenderOptions): RenderResult {
    const { body, lineOffset } = stripFrontmatter(markdown);
    const headings: TocHeading[] = [];
    const slugCounts = new Map<string, number>();

    const md = new MarkdownIt({
        html: true,
        linkify: true,
        typographer: true,
        breaks: false,
        highlight: (str: string, lang: string): string => {
            const cleanLang = (lang || '').trim().split(/\s+/)[0].toLowerCase();
            if (cleanLang && cleanLang !== 'mermaid' && hljs.getLanguage(cleanLang)) {
                try {
                    const highlighted = hljs.highlight(str, {
                        language: cleanLang,
                        ignoreIllegals: true,
                    }).value;
                    return `<pre class="hljs" data-lang="${escapeHtmlAttr(cleanLang)}"><code class="language-${escapeHtmlAttr(cleanLang)}">${highlighted}</code></pre>`;
                } catch {
                    // Fall back to escaped plain code block
                }
            }
            const langAttr = cleanLang ? ` data-lang="${escapeHtmlAttr(cleanLang)}"` : '';
            return `<pre class="hljs"${langAttr}><code>${md.utils.escapeHtml(str)}</code></pre>`;
        },
    });

    const addSourceLine = (token: { map?: [number, number] | null; attrSet: (k: string, v: string) => void }): number | null => {
        if (token.map && token.map.length > 0) {
            const line = token.map[0] + lineOffset + 1;
            token.attrSet('data-source-line', String(line));
            return line;
        }
        return null;
    };

    // Track current block source line for inline tokens (such as images)
    let currentBlockLine: number | null = null;

    const blockRules = [
        'paragraph_open',
        'blockquote_open',
        'bullet_list_open',
        'ordered_list_open',
        'list_item_open',
        'table_open',
        'hr',
    ];

    for (const ruleName of blockRules) {
        const defaultRule = md.renderer.rules[ruleName] ||
            ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts));
        md.renderer.rules[ruleName] = (tokens, idx, opts, env, self) => {
            const line = addSourceLine(tokens[idx]);
            if (line !== null) {
                currentBlockLine = line;
            }
            return defaultRule(tokens, idx, opts, env, self);
        };
    }

    // Fence / code blocks (with offline Mermaid diagram containers)
    const defaultFence = md.renderer.rules.fence ||
        ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts));
    md.renderer.rules.fence = (tokens, idx, opts, env, self) => {
        const token = tokens[idx];
        const line = token.map ? token.map[0] + lineOffset + 1 : null;
        if (line !== null) {
            currentBlockLine = line;
        }
        const infoLang = (token.info || '').trim().split(/\s+/)[0].toLowerCase();
        if (infoLang === 'mermaid') {
            const lineAttr = line !== null ? ` data-source-line="${line}"` : '';
            const source = token.content.trim();
            return (
                `<div class="doc-mermaid-frame" data-mermaid-source="${escapeHtmlAttr(source)}"${lineAttr}>` +
                `<div class="doc-mermaid-canvas"><pre class="doc-mermaid-fallback">${escapeHtmlAttr(source)}</pre></div>` +
                `<button type="button" class="doc-image-comment-btn" title="Comment on this diagram" aria-label="Comment on this diagram">💬 Comment</button>` +
                `</div>\n`
            );
        }
        const rendered = defaultFence(tokens, idx, opts, env, self);
        if (line !== null) {
            return rendered.replace(/<pre\b/, `<pre data-source-line="${line}"`);
        }
        return rendered;
    };

    // Headings with slug IDs and TOC collection
    md.renderer.rules.heading_open = (tokens, idx, opts, _env, self) => {
        const token = tokens[idx];
        const line = addSourceLine(token);
        if (line !== null) {
            currentBlockLine = line;
        }
        const inlineToken = tokens[idx + 1];
        const text = inlineToken ? inlineToken.content.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*_~]/g, '').trim() : '';
        const baseSlug = slugifyHeading(text);
        const count = slugCounts.get(baseSlug) ?? 0;
        slugCounts.set(baseSlug, count + 1);
        const id = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`;
        token.attrSet('id', id);

        const level = Number(token.tag.slice(1));
        if (level >= 2 && level <= 4 && text.length > 0) {
            headings.push({ level, text, id, sourceLine: line });
        }
        return self.renderToken(tokens, idx, opts);
    };

    // Links: rewrite relative .md links for in-viewer navigation, external links for browser
    const defaultLinkOpen = md.renderer.rules.link_open ||
        ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts));
    md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
        const token = tokens[idx];
        const href = token.attrGet('href') ?? '';

        if (href.startsWith('#')) {
            token.attrSet('data-anchor', href.slice(1));
            token.attrSet('class', 'doc-link doc-link-anchor');
        } else if (/^(https?:|mailto:)/i.test(href)) {
            token.attrSet('data-external-href', href);
            token.attrSet('class', 'doc-link doc-link-external');
            token.attrSet('title', href);
        } else {
            const resolved = resolveRelativeDocLink(options.relativePath, href);
            if (resolved) {
                token.attrSet('data-doc-path', resolved.relativePath);
                if (resolved.anchor) {
                    token.attrSet('data-anchor', resolved.anchor);
                }
                token.attrSet('class', 'doc-link doc-link-internal');
                token.attrSet('title', resolved.relativePath);
            }
        }
        return defaultLinkOpen(tokens, idx, opts, env, self);
    };

    // Images: resolve webview URI, preserve original src, wrap for commenting
    md.renderer.rules.image = (tokens, idx) => {
        const token = tokens[idx];
        const originalSrc = token.attrGet('src') ?? '';
        const alt = token.content || token.attrGet('alt') || '';
        const title = token.attrGet('title') ?? '';
        const resolvedSrc = options.resolveImageUri(originalSrc);
        const lineAttr = currentBlockLine !== null ? ` data-source-line="${currentBlockLine}"` : '';
        const titleAttr = title ? ` title="${escapeHtmlAttr(title)}"` : '';

        return (
            `<span class="doc-image-frame" data-original-src="${escapeHtmlAttr(originalSrc)}" data-image-alt="${escapeHtmlAttr(alt)}"${lineAttr}>` +
            `<img src="${escapeHtmlAttr(resolvedSrc)}" alt="${escapeHtmlAttr(alt)}"${titleAttr} loading="lazy" />` +
            `<button type="button" class="doc-image-comment-btn" title="Comment on this image" aria-label="Comment on this image">Comment</button>` +
            `</span>`
        );
    };

    let html = md.render(body);
    html = sanitizeDocumentationHtml(html, options.resolveImageUri);

    // Transform GitHub-style alert blockquotes: > [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION]
    html = html.replace(
        /<blockquote([^>]*)>\s*<p([^>]*)>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:<br\s*\/?>|\s+)([\s\S]*?)<\/p>/gi,
        (_match, bqAttrs: string, pAttrs: string, kind: string, rest: string) => {
            const lower = kind.toLowerCase();
            const label = kind.charAt(0).toUpperCase() + kind.slice(1).toLowerCase();
            return (
                `<blockquote${bqAttrs} class="doc-callout doc-callout-${lower}">` +
                `<div class="doc-callout-title">${label}</div>` +
                `<p${pAttrs}>${rest}</p>`
            );
        }
    );

    // Transform task-list items: <li>[ ] ... or <li>[x] ...
    html = html.replace(
        /<li([^>]*)>(\s*(?:<p[^>]*>)?)\s*\[([ xX])\]\s+/g,
        (_match, liAttrs: string, pPrefix: string, checked: string) => {
            const isChecked = checked.toLowerCase() === 'x';
            return (
                `<li${liAttrs} class="doc-task-item">${pPrefix}` +
                `<input type="checkbox" class="doc-task-checkbox" disabled${isChecked ? ' checked' : ''} /> `
            );
        }
    );

    return { html, headings };
}

/**
 * Strips executable/unsafe HTML constructs while preserving standard documentation HTML
 * (such as <div align="center">, <details>, <summary>, <br>, <img>, <table>, <kbd>, <sup>, <sub>).
 * Also rewrites relative src attributes on raw HTML <img> elements to webview URIs.
 */
function sanitizeDocumentationHtml(
    html: string,
    resolveImageUri: (originalSrc: string) => string
): string {
    let safe = html
        .replace(/<\s*(script|iframe|object|embed|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
        .replace(/<\s*(script|iframe|object|embed|style)\b[^>]*\/?\s*>/gi, '')
        .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\b(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');

    // Resolve relative src on raw HTML <img> tags (skipping URIs that already have a scheme)
    safe = safe.replace(
        /<img\b([^>]*?)\bsrc=(["'])([^"']+)\2([^>]*?)>/gi,
        (full, before: string, quote: string, src: string, after: string) => {
            if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//')) {
                return full;
            }
            const resolved = resolveImageUri(src);
            return `<img${before}src=${quote}${escapeHtmlAttr(resolved)}${quote}${after}>`;
        }
    );

    return safe;
}
