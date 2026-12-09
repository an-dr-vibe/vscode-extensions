<div align="center">
  <img src="./resources/icon.png" height="128"/>
  <samp>
    <h1>an-dr: Commits (MIT) for Visual Studio Code</h1>
    <h3>An MIT-licensed Git graph with visual history, branch actions, and repository controls.</h3>
  </samp>
</div>

## Provenance

This extension derives exclusively from the MIT-licensed
[neo-git-graph](https://github.com/asispts/neo-git-graph) codebase. The exact
upstream revision and copyright notices are recorded in [NOTICE.md](NOTICE.md).
It is an independent an-dr extension and is not affiliated with the original
Git Graph project.

## Features

- **Graph view**: See branches, tags, and uncommitted changes in one graph
- **Commit details**: Click a commit to see message, files, and diffs
- **Branch actions**: Create, checkout, rename, delete, and merge
- **Tag actions**: Create, delete, and push tags
- **Commit actions**: Checkout, cherry-pick, revert, and reset
- **Avatar support**: Optional avatars from GitHub, GitLab, or Gravatar
- **Working tree**: Stage, unstage, discard, and commit from the uncommitted row
- **Remotes**: Push branches (optionally with `--force-with-lease`), pull or delete remote branches, and add, rename, or remove remotes
- **Drag and drop**: Drag a branch or tag badge onto a commit to move, reset, or rebase onto it
- **Submodules**: A banner flags uninitialized or out-of-date submodules and updates them
- **Sidebar**: A source-control panel behind its own **Commits** icon in the Activity Bar, built from the graph tab's own widgets. Top to bottom: the repository selector with submodules; the checked-out branch with its ahead/behind counts and fetch, pull, and push buttons; the current commit's short hash, title, author, and date; the changes tree with stage, unstage, discard, in a box of its own; and the commit form at the bottom, a title and a description (Ctrl+Enter commits, amend fills in the last message). Branches and the graph stay in the editor tab, which a title-bar button opens, and a badge on the icon counts uncommitted changes
- **Status bar**: Like VS Code's Git items, the repository (click to switch), the branch or a detached HEAD's commit with the working-tree indicator (click to check out or create a branch), and the ahead/behind counts (click to pull, then push), plus optional fetch, pull, and push buttons
- **Multi-repo**: Work with multiple repositories in one workspace
- **Devcontainer ready**: Works in remote and container environments

## Configuration

All settings use the `an-dr-com-mit-s` prefix.

| Setting                       | Default         | Description                                         |
| ----------------------------- | --------------- | --------------------------------------------------- |
| `autoCenterCommitDetailsView` | `true`          | Center commit details when opened                   |
| `dateFormat`                  | `"Date & Time"` | `"Date & Time"`, `"Date Only"`, or `"Relative"`     |
| `dateType`                    | `"Author Date"` | `"Author Date"` or `"Commit Date"`                  |
| `fetchAvatars`                | `false`         | Fetch avatars (sends email to external services)    |
| `graphColours`                | 12 defaults     | Colors for graph lines                              |
| `graphStyle`                  | `"rounded"`     | `"rounded"` or `"angular"`                          |
| `initialLoadCommits`          | `300`           | Commits to load on open                             |
| `loadMoreCommits`             | `100`           | Commits to load on demand                           |
| `maxDepthOfRepoSearch`        | `0`             | Folder depth for repo search                        |
| `showCurrentBranchByDefault`  | `false`         | Show only current branch on open                    |
| `showStatusBarItem`           | `true`          | Show status bar button                              |
| `statusBarButtons.fetch`      | `true`          | Show a Fetch button in the status bar               |
| `statusBarButtons.pull`       | `true`          | Show a Pull button in the status bar                |
| `statusBarButtons.push`       | `true`          | Show a Push button in the status bar                |
| `timeFormat`                  | `"system"`      | `"system"`, `"12h"`, or `"24h"` in the date column  |
| `statusBarIconOnly`           | `true`          | Hide the branch label; retain icon and dirty counts |
| `showUncommittedChanges`      | `true`          | Show uncommitted changes node                       |
| `tabIconColourTheme`          | `"colour"`      | `"colour"` or `"grey"`                              |

## Installation

The view, its protocol, and the Git backend come from the [Commits](https://github.com/an-dr/commits) repository's shared packages, checked out at `vendor/commits` (see [ADR-004](docs/adr/ADR-004-take-the-shared-packages-from-the-commits-submodule.md)). The repository's `install.ps1` checks the submodule out and builds the extension. To build it by hand:

```sh
git submodule update --init vendor/commits
npm install
npm run compile
npm test
```

Open the graph with **an-dr: Commits (MIT): View Git Graph** from the Command Palette or the **Commits** icon in the Activity Bar.

## License

MIT — see [LICENSE](LICENSE).

See [NOTICE.md](NOTICE.md) for the source baseline and attribution.
