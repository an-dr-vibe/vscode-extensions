# ADR-005: Build the sidebar from the shared widgets

> Supersedes the integration-contract part of [ADR-004](ADR-004-take-the-shared-packages-from-the-commits-submodule.md): the contract now names the `core-*` packages. Taking them from the `vendor/commits` submodule stands.

## Problem

The sidebar behind the Commits icon either ran a second copy of the whole graph tab, too wide for a sidebar and with no place for staging and committing, or a separate page with its own Git code, which looked and behaved unlike the tab and listed no submodules. The tab's repository selector, branch panel and commit rows were private to the shared graph view, so neither approach could reuse them.

## Decision

The Commits repository splits its shared core into `core-protocol`, `core-backend`, `core-ui-widgets` and `core-ui-graph-view` (its ADR-015), and moves the repository options and commit rows into `core-ui-widgets`. The extension consumes those four packages and `webview-shell` from `vendor/commits`; their paths are the integration contract.

The sidebar is a page of this extension (`src/sidebar`, `src/webview/sidebar`) that stacks the shared widgets: the repository dropdown, the branch panel, the commit rows and graph lanes for the checked-out branch, and the changes panel with its commit footer. It runs on the same bridge and message handlers as the tab, so repositories, submodules, branches, staging and committing go through one code path. Its layout lives only in `sidebar.css`, on top of the tab's stylesheets.

## Rationale

A VS Code sidebar is specific to this host, so it belongs here; the widgets it is made of are not, so they belong in the shared packages, where the tab uses them too.

## Rejected alternatives

- A sidebar layout mode in the shared graph view: one implementation, but a VS Code surface inside the shared view.
- A sidebar with its own Git code and widgets: no change upstream, but a second implementation that drifts from the tab, as the first version of it did.
