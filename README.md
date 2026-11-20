# GitFlow Graph

GitFlow Graph is a visual Git workspace for Visual Studio Code.

## Development

1. Install Git and Node.js 22.12 or later.
2. Open this folder in VS Code, run `npm ci`, then run `npm run compile`.
3. Press F5 and open a Git repository in the Extension Development Host.
4. Run **GitFlow Graph: Open** from the Command Palette, or click the branch status item.

The extension requires workspace trust. Use `gitflowGraph.gitPath` if Git is not on
your PATH and `gitflowGraph.pageSize` to adjust the history page size.

Use the repository picker in a multi-root workspace. The working-tree pane can
stage and unstage files and create or amend a commit. Select a commit to create
a branch at it without switching the current checkout.

The history view renders a virtualized SVG commit graph with local and remote
branch labels and a HEAD marker. Use **Load more** to fetch older pages.
