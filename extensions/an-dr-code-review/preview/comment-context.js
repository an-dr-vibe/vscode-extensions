// Runs inside the built-in Markdown preview. On right-click it tags the clicked block with
// its source file, source line, and the selected text, so the extension's "Add Review
// Comment" menu item knows where the comment belongs. The preview marks each block with
// data-line, its zero-based line in the Markdown source.
(function () {
    function previewSource() {
        const meta = document.getElementById('vscode-markdown-preview-data');
        try {
            return JSON.parse(meta.getAttribute('data-settings')).source;
        } catch {
            return undefined;
        }
    }

    document.addEventListener('contextmenu', function (event) {
        const block = event.target instanceof Element ? event.target.closest('[data-line]') : null;
        const target = block || document.body;
        const line = block ? Number(block.getAttribute('data-line')) : undefined;
        const context = {
            anDrReviewSource: previewSource(),
            anDrReviewLine: Number.isFinite(line) ? line : undefined,
            anDrReviewQuote: String(window.getSelection() || '').trim(),
        };
        target.setAttribute('data-vscode-context', JSON.stringify(context));
    }, true);
})();
