import assert from 'node:assert/strict';
import test from 'node:test';
import { findHighlightSlices } from '../textHighlight';

test('findHighlightSlices matches text spanning inline formatted nodes', () => {
    const segments = [
        { text: 'Use ', blockId: 1, sourceLine: 10 },
        { text: 'npm test', blockId: 1, sourceLine: 10 },
        { text: ' to verify changes.', blockId: 1, sourceLine: 10 },
    ];

    const slices = findHighlightSlices(segments, {
        selectedText: 'Use npm test to verify',
    });

    assert.deepEqual(slices, [
        { segmentIndex: 0, startOffset: 0, endOffset: 4 },
        { segmentIndex: 1, startOffset: 0, endOffset: 8 },
        { segmentIndex: 2, startOffset: 0, endOffset: 10 },
    ]);
});

test('findHighlightSlices matches across block boundaries with newline normalization', () => {
    const segments = [
        { text: 'First paragraph.', blockId: 1, sourceLine: 3 },
        { text: 'Second paragraph.', blockId: 2, sourceLine: 5 },
    ];

    const slices = findHighlightSlices(segments, {
        selectedText: 'First paragraph.\n\nSecond paragraph.',
    });

    assert.deepEqual(slices, [
        { segmentIndex: 0, startOffset: 0, endOffset: 16 },
        { segmentIndex: 1, startOffset: 0, endOffset: 17 },
    ]);
});

test('findHighlightSlices disambiguates repeated text using context and source line', () => {
    const segments = [
        { text: 'alpha target beta', blockId: 1, sourceLine: 4 },
        { text: 'gamma target delta', blockId: 2, sourceLine: 20 },
    ];

    const slices = findHighlightSlices(segments, {
        selectedText: 'target',
        contextBefore: 'gamma',
        contextAfter: 'delta',
        sourceLine: 20,
    });

    assert.deepEqual(slices, [
        { segmentIndex: 1, startOffset: 6, endOffset: 12 },
    ]);
});

test('WEBVIEW_SCRIPT parses as valid JavaScript and preserves regex escapes', async () => {
    const { WEBVIEW_SCRIPT } = await import('../webviewScript');
    assert.doesNotThrow(() => new Function(WEBVIEW_SCRIPT));
    assert.match(WEBVIEW_SCRIPT, /\/\\s\+\/g/);
    assert.match(WEBVIEW_SCRIPT, /\/\\s\/\.test/);
});
