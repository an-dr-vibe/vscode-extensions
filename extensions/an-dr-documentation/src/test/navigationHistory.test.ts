import assert from 'node:assert/strict';
import test from 'node:test';
import { NavigationHistory } from '../navigationHistory';

test('NavigationHistory supports push, back, forward, and truncates forward stack on new navigation', () => {
    const history = new NavigationHistory();
    assert.equal(history.canGoBack(), false);
    assert.equal(history.canGoForward(), false);

    history.push({ relativePath: 'README.md' });
    history.push({ relativePath: 'docs/guide.md' });
    history.push({ relativePath: 'docs/api.md', anchor: 'auth' });

    assert.equal(history.canGoBack(), true);
    assert.equal(history.canGoForward(), false);

    assert.deepEqual(history.back(), { relativePath: 'docs/guide.md', anchor: undefined });
    assert.equal(history.canGoBack(), true);
    assert.equal(history.canGoForward(), true);

    assert.deepEqual(history.forward(), { relativePath: 'docs/api.md', anchor: 'auth' });
    assert.equal(history.canGoForward(), false);

    // Go back and navigate to a new page: forward history is cleared
    history.back();
    history.push({ relativePath: 'docs/faq.md' });
    assert.equal(history.canGoForward(), false);
    assert.deepEqual(history.current, { relativePath: 'docs/faq.md', anchor: undefined });
    assert.deepEqual(history.back(), { relativePath: 'docs/guide.md', anchor: undefined });
});

test('NavigationHistory deduplicates consecutive identical entries', () => {
    const history = new NavigationHistory();
    history.push({ relativePath: 'docs/index.md' });
    history.push({ relativePath: 'docs/index.md' });
    assert.equal(history.canGoBack(), false);

    history.push({ relativePath: 'docs/index.md', anchor: 'intro' });
    assert.equal(history.canGoBack(), true);
});

test('NavigationHistory prunes deleted files cleanly', () => {
    const history = new NavigationHistory();
    history.push({ relativePath: 'README.md' });
    history.push({ relativePath: 'docs/deleted.md' });
    history.push({ relativePath: 'docs/keep.md' });

    history.prune(new Set(['readme.md', 'docs/keep.md']));
    assert.deepEqual(history.current, { relativePath: 'docs/keep.md', anchor: undefined });
    assert.deepEqual(history.back(), { relativePath: 'README.md', anchor: undefined });
    assert.equal(history.canGoBack(), false);
});
