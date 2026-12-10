# Changelog

## [Unreleased]

### Changed

- Double-clicking a commit opens the files panel on it instead of unfolding the row; the unfolded view and the autoCenterCommitDetailsView setting are gone
- The extension is named an-dr: Commits, without (MIT), uses the Commits app logo, and shows a simplified one-colour version of it in the Activity Bar, the sidebar title bar and the graph tab; the tabIconColourTheme setting is gone
- The Commits sidebar has its own icon in the Activity Bar instead of sitting in the Source Control sidebar
- The sidebar shows the branch with ahead/behind counts, the current commit, the changes in a box of their own, and the commit form at the bottom; branches and the graph moved out to the editor tab
- The commit form takes a title and a description, Commit waits for a title, and amend fills in the last commit's message
- The graph tab's toolbar has separate Fetch and Pull buttons, ordered Fetch, Pull, Push, Refresh, and the filter box shrinks instead of sliding under them
- The status bar shows the repository, the branch or detached commit, and the ahead/behind counts like VS Code's Git items; clicking them switches repository, checks out a branch, or pulls then pushes

### Added

- A source-control sidebar in place of the copy of the graph, made of the graph tab's widgets: repository selector with submodules, the checked-out branch and commit, and staging and committing changes
- An open-the-graph button in the sidebar's title bar
- A badge on the Activity Bar icon counting uncommitted changes
- The graph tab's files panel ends in a details area that follows the selection: one commit with its Markdown message, which can be folded, two commits and how they relate, or a summary of many; a details window opens from it or by clicking a commit's circle
- The commit form, in the graph tab and the sidebar, shows who the commit will be recorded as, and a window sets the author for this repository, for all repositories, or for the next commit only

### Fixed

- Fetch, pull, push, and submodule update work when VS Code was started with a Git wrapper's environment

## [3.0.0] - 2026-07-30

The MIT-licensed rebuild of **an-dr: Commits**, derived solely from
[neo-git-graph](https://github.com/asispts/neo-git-graph). It carries the
version forward past the 2.x series it replaces, so upgrading is never a
downgrade.

While the transition is in progress this ships under the temporary
`an-dr-com-mit-s` identity and installs **alongside** an-dr-commits 2.x, with
its own commands, settings, and stored state. Nothing is shared, and removing
it leaves the 2.x extension untouched.

### Added

- The full nine-command public surface: view, add/remove repository, fetch,
  pull, push, version, open file, and clear avatar cache
- Git credential prompts, so authenticated fetch, pull, and push ask for
  credentials instead of hanging without a terminal
- Inline blame for the active line, with message format, hover detail, author
  alias, whitespace and move/copy detection, delay, and file-size limit
- Author avatars with procedural patterns and coloured initials, in
  configurable shape and size
- File-type icons in the commit file tree
- A shared repository status feeding the status bar

### Changed

- The extension is named an-dr: Commits, without (MIT), uses the Commits app logo, and shows a simplified one-colour version of it in the Activity Bar, the sidebar title bar and the graph tab; the tabIconColourTheme setting is gone
- Workspace state is stored under versioned keys and never writes the keys
  2.x uses, so rolling back to 2.x keeps its stored state intact

### Not yet ported

Present in 2.x, absent here: the Activity Bar sidebar, the changes and files
panels, full-diff view modes, and 29 of the 34 retained settings. Track
progress in `docs/roadmap/compatibility/transition-plan.md`.

## [0.5.0] - 2026-07-24

### Added

- Git Graph button in the Source Control view title
- Centralized logging with a dedicated "Git Graph" output channel

### Changed

- The extension is named an-dr: Commits, without (MIT), uses the Commits app logo, and shows a simplified one-colour version of it in the Activity Bar, the sidebar title bar and the graph tab; the tabIconColourTheme setting is gone
- Optimize extension initialization logic
- Replace the "Locate HEAD" button with a highlighted HEAD commit row in the graph
- Status bar: add icons for the active and watching states
- Simplify localization to use English-string keys extracted with @vscode/l10n-dev

### Fixed

- Native browser context menu appearing over the graph in browser-based VS Code (vscode.dev / Codespaces)
- Header layout quirks around the refresh button

## [0.4.0] - 2026-04-10

### Added

- Full internationalization (i18n) support with multiple languages
- Language support: English (default), Simplified Chinese (简体中文), Traditional Chinese (繁體中文)

### Fixed

- Escape HTML in git output before rendering

## [0.3.0] - 2026-03-26

### Added

- Introduce gitClient based on simple-git
- Added a button to locate HEAD in the graph

### Changed

- The extension is named an-dr: Commits, without (MIT), uses the Commits app logo, and shows a simplified one-colour version of it in the Activity Bar, the sidebar title bar and the graph tab; the tabIconColourTheme setting is gone
- Extract webview bridge
- Extract webview lifecycle

## [0.2.0] - 2026-03-17

### Added

- Add initial test suite and CI configuration

### Fixed

- Remove information message

## [0.1.1] - 2026-02-23

### Changed

- The extension is named an-dr: Commits, without (MIT), uses the Commits app logo, and shows a simplified one-colour version of it in the Activity Bar, the sidebar title bar and the graph tab; the tabIconColourTheme setting is gone
- Migrate build system to esbuild and upgrade dependencies
- Add oxlint linter and oxfmt formatter

## [0.1.0] - 2026-02-18

Initial release

[Unreleased]: https://github.com/asispts/neo-git-graph/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/asispts/neo-git-graph/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/asispts/neo-git-graph/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/asispts/neo-git-graph/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/asispts/neo-git-graph/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/asispts/neo-git-graph/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/asispts/neo-git-graph/releases/tag/v0.1.0
