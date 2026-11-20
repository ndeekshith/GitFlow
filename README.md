# GitFlow Graph

GitFlow Graph is a visual Git workspace for Visual Studio Code.

## Development

1. Install Git and Node.js 22.12 or later.
2. Open this folder in VS Code, run `npm ci`, then run `npm run compile`.
3. Press F5 and open a Git repository in the Extension Development Host.
4. Run **GitFlow Graph: Open** from the Command Palette, or click the branch status item.

The extension requires workspace trust. Use `gitflowGraph.gitPath` if Git is not on
your PATH and `gitflowGraph.pageSize` to adjust the history page size.

Use the repository picker for multi-root workspaces and repositories in
subdirectories. Nested repositories are discovered by VS Code's built-in Git
extension, using its repository discovery settings (including
`git.autoRepositoryDetection` and `git.repositoryScanMaxDepth`). The
working-tree pane can stage and unstage files and create or amend a commit.
Select a commit to create a branch at it without switching the current checkout.

The history view renders a virtualized SVG commit graph with local and remote
branch labels and a HEAD marker. Use **Load more** to fetch older pages.
Selecting a commit shows its full message, metadata, changed files and diff.

Checkout and delete local branches from the branch list, and push or pull the
current branch using the toolbar. Push requires a configured upstream; use the
Git terminal for other commands or interactive authentication. Drag a local
branch onto another (or use the merge selectors) to switch to the target and
merge the source. The working tree must be clean first. Resolve UTF-8 text
conflicts by editing the complete file in the working-tree pane and saving it
to stage the resolution. Binary, deleted, and non-UTF-8 conflicts require Git
or another editor. Merge conflicts and incomplete merges still need a commit
after all files have been resolved.
