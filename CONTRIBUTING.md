# Contributing to GitFlow Graph

We welcome contributions to GitFlow Graph. Follow these guidelines to get started.

## Development Setup

1. Clone your fork of the repository:
   ```bash
   git clone https://github.com/<your-username>/gitflow-graph.git
   cd gitflow-graph
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Compile the extension and the webview interface:
   ```bash
   npm run compile
   ```
4. Run the automated test suite:
   ```bash
   npm test
   ```

## Development Workflow

- Run `npm run typecheck` to check TypeScript types for both the extension host and webview code.
- Launch the VS Code Extension Development Host by pressing `F5` in VS Code / Antigravity.
- Use `npm run format` and `npm run lint` before committing code.

## Submitting Pull Requests

1. Create a feature branch: `git checkout -b feature/my-feature`.
2. Commit your changes with clear, descriptive commit messages.
3. Ensure all automated tests pass: `npm test`.
4. Push your branch to GitHub and open a Pull Request.
