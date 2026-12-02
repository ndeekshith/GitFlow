# GitFlow Graph


> **Using VS Code?** Install the official **GitFlow Graph** extension directly from the Marketplace:
> 1. Open the **Extensions** view (`Ctrl+Shift+X` / `Cmd+Shift+X`).
> 2. Search for `gitflow-graph.gitflow-graph` and click **Install**.


A visual Git graph and repository management extension for VS Code featuring an interactive commit graph, two-panel visual merge conflict editor, and GitHub-style diff viewer.

## Features

- **Interactive History Graph**: Multi-branch layout with smooth curved commit lanes, badges for active HEAD, local and remote branches.
- **Inline Commit Details**: Click any commit to view metadata, parent hashes, and an expandable GitHub-style colored diff viewer directly in the graph.
- **Git Operations**:
  - **Checkout**: Checkout commits in detached HEAD mode or switch branches directly from the toolbar or sidebar.
  - **Tagging**: Create lightweight and annotated Git tags on any commit.
  - **Stash**: Stash uncommitted changes and pop stashes with one click.
  - **Revert**: Revert specific commits safely.
  - **Branch & Merge**: Drag-and-drop branch merging and branch creation from any commit.
- **2-Panel Merge Conflict Resolver**: Visual side-by-side comparison (Current vs. Incoming) with one-click resolution buttons and editable output dock.
- **File Icon System**: File-specific icons for TypeScript, React, styles, config files, and documentation in file lists and diff headers.

## Getting Started

1. Open this project in VS Code.
2. Build the project:
   ```bash
   npm install
   npm run compile
   ```
3. Press `F5` to open the Extension Development Host.
4. Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on macOS) and run `GitFlow Graph: Open`.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
