# ADR-004: Take the shared packages from the Commits submodule

> Superseded in part by [ADR-005](ADR-005-build-the-sidebar-from-the-shared-widgets.md): the integration contract now names the `core-*` packages.

Supersedes [ADR-003](ADR-003-host-independent-core-package.md) on where the core lives. Its boundary — a package consumed by name, with no `vscode` import inside it — stands.

## Problem

The standalone Commits app copied `packages/core` from this extension and then grew it: multi-branch selection, a working-tree panel with staging and committing, a new branch panel, ref drag and drop, remote management, submodule status, and a separate `webview-shell` package holding the page markup, strings, and styles. The copy here stayed at the old snapshot, so the two hosts drifted apart, and every feature landed in one of them only.

## Decision

- The extension consumes `packages/core` and `packages/webview-shell` from the Commits repository, checked out as the `vendor/commits` submodule. Those two paths are the integration contract the Commits repository's ADR-007 promises not to move.
- The npm workspace points at the submodule's packages, so `@an-dr/commits-core` and `@an-dr/commits-webview-shell` still resolve by name, and esbuild, TypeScript, and Vitest alias those names to the same folders.
- Host-independent code that the extension needs and the app does not, such as the simple-git backend for the app's protocol additions, is added to the shared packages in the Commits repository rather than here.
- The VS Code side stays here: the message handlers, credentials, the editor tab, the Source Control sidebar view, and the status bar.

## Rationale

One copy of the view and its protocol is the only way the two hosts keep the same foundation. ADR-003 deferred a submodule because the interface was still moving and every edit would cost two commits and a pointer bump; the interface has since been settled by the app, and the cost of drift has proved larger than the cost of the pointer.

## Consequences

- A clone needs `git submodule update --init` before it builds; `install.ps1` runs it, and `esbuild.js` stops with that command when the folder is empty.
- Unit tests for shared webview modules belong in the Commits repository. Tests here cover the extension's own code and the shared view as this host renders it.
- The submodule pins a commit, so a shared change reaches the extension only when the pointer moves.

## Rejected alternatives

- **Keep a copied snapshot and re-import.** The app modified the core in place, so a re-import conflicts rather than replaces, and the copy goes stale again at once.
- **Resolve the packages from a sibling checkout in dev-suite.** It works only inside that suite and breaks a standalone clone of this repository.
