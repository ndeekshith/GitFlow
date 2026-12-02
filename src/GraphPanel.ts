import { randomBytes } from "node:crypto";
import { realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import * as vscode from "vscode";
import { GitService } from "./git/GitService.js";
import { RepoWatcher } from "./git/RepoWatcher.js";
import { collectRepos } from "./git/discoverRepos.js";
import {
  isRequest,
  type Mutation,
  type Repo,
  type Reply,
  type Status,
} from "./shared/messages.js";

export class GraphPanel implements vscode.Disposable {
  private readonly lifetime = new AbortController();
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly repos = new Map<string, Repo>();
  private readonly watched = new Map<string, Promise<RepoWatcher>>();
  private readonly suppressWatchUntil = new Map<string, number>();
  private gitApi?: GitApi;
  private gitApiInitialization?: Promise<void>;
  private gitApiSubscriptions: vscode.Disposable[] = [];

  constructor(
    private readonly panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    private readonly git: GitService,
    private readonly updateStatus: (status: Status) => void,
    closed: () => void,
  ) {
    const webview = panel.webview;
    const asset = (name: string) =>
      webview.asWebviewUri(
        vscode.Uri.joinPath(extensionUri, "dist", "webview", "assets", name),
      );
    const nonce = randomBytes(24).toString("base64");
    this.subscriptions.push(
      panel.onDidDispose(() => {
        this.release();
        closed();
      }),
      webview.onDidReceiveMessage((value: unknown) => this.receive(value)),
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.refresh()),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration("gitflowGraph")) this.refresh();
      }),
    );
    webview.html = `<!doctype html>
      <html lang="en"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${webview.cspSource};">
      <link rel="stylesheet" href="${asset("index.css")}">
      <title>GitFlow Graph</title></head>
      <body><div id="root"></div><script type="module" nonce="${nonce}" src="${asset("main.js")}"></script></body></html>`;
  }

  reveal() {
    this.panel.reveal();
  }

  refresh(repo?: string) {
    void this.panel.webview.postMessage({ type: "refresh", repo });
  }

  private async receive(value: unknown) {
    if (!isRequest(value)) {
      console.warn("GitFlow Graph: ignored malformed webview request.");
      return;
    }
    const signal = this.lifetime.signal;
    let reply: Reply;
    try {
      let output: ReplySuccess;
      if (value.type === "repos") {
        const folders = (vscode.workspace.workspaceFolders ?? []).filter(
          ({ uri }) => uri.scheme === "file",
        );
        await this.initializeGitApi();
        const roots = await Promise.all(
          folders.map(({ uri }) => this.git.root(uri.fsPath, signal)),
        );
        signal.throwIfAborted();
        const discovered = collectRepos(
          folders.map(({ uri, name }) => ({ path: uri.fsPath, name })),
          roots,
          (this.gitApi?.repositories ?? [])
            .filter(({ rootUri }) => rootUri.scheme === "file")
            .map(({ rootUri }) => rootUri.fsPath),
        );
        this.repos.clear();
        for (const repo of discovered) this.repos.set(repo.id, repo);
        for (const [id, watcher] of this.watched) {
          if (!this.repos.has(id)) {
            this.watched.delete(id);
            void watcher.then(
              (item) => item.dispose(),
              () => undefined,
            );
          }
        }
        output = [...this.repos.values()];
      } else if (value.type === "mutate") {
        const repo = this.repos.get(value.input.repo);
        if (!repo) throw new Error("This repository is no longer available.");
        const mutation = value.input.mutation;
        const prompt =
          mutation.action === "commit" && mutation.amend
            ? [
                "Amending rewrites the current commit. Continue?",
                "Amend Commit",
              ]
            : mutation.action === "merge"
              ? [
                  `Switch to ${mutation.target} and merge ${mutation.source} into it?`,
                  "Switch and Merge",
                ]
              : mutation.action === "deleteBranch"
                ? [`Delete local branch ${mutation.name}?`, "Delete Branch"]
                : mutation.action === "discard"
                  ? [
                      `Discard changes in ${mutation.path}? This cannot be undone.`,
                      "Discard Changes",
                    ]
                  : mutation.action === "revert"
                    ? [
                        `Revert commit ${mutation.sha.slice(0, 7)}? This creates a new commit undoing its changes.`,
                        "Revert Commit",
                      ]
                    : mutation.action === "resolve" &&
                        /^(?:<{7}|={7}|>{7})(?: |$)/m.test(mutation.content)
                      ? [
                          "The file still contains conflict markers. Save and stage it anyway?",
                          "Save and Stage",
                        ]
                      : undefined;
        if (prompt) {
          const [message, confirm] = prompt;
          if (
            (await vscode.window.showWarningMessage(
              message,
              { modal: true },
              confirm,
            )) !== confirm
          ) {
            await this.panel.webview.postMessage({
              id: value.id,
              ok: true,
              output: false,
            } satisfies Reply);
            return;
          }
        }
        // Prevent RepoWatcher from firing a redundant snapshot right after our own mutation
        this.suppressWatchUntil.set(repo.id, Date.now() + 60_000);
        try {
          output = await this.git.mutate(repo.id, mutation, signal);
        } finally {
          this.suppressWatchUntil.set(repo.id, Date.now() + 900);
        }
        if (output && mutation.action !== "stage" && mutation.action !== "unstage") {
          void vscode.window.showInformationMessage(this.successMessage(mutation));
        }
      } else {
        const repo = this.repos.get(value.input.repo);
        if (!repo) throw new Error("This repository is no longer available.");
        if (value.type === "terminal") {
          vscode.window
            .createTerminal({
              name: `Git: ${repo.name}`,
              cwd: vscode.Uri.file(repo.id),
            })
            .show();
          output = true;
        } else if (value.type === "openFile") {
          const fullPath = await this.safeRepoFile(repo.id, value.input.path);
          await vscode.window.showTextDocument(vscode.Uri.file(fullPath), {
            preview: true,
          });
          output = true;
        } else if (value.type === "openDiff") {
          const fullPath = await this.safeRepoFile(repo.id, value.input.path);
          const fileUri = vscode.Uri.file(fullPath);
          try {
            await vscode.commands.executeCommand("git.openChange", fileUri);
          } catch {
            await vscode.window.showTextDocument(fileUri, { preview: true });
          }
          output = true;
        } else if (value.type === "status") {
          const status = await this.git.statusOnly(repo.id, signal);
          signal.throwIfAborted();
          this.updateStatus(status);
          output = status;
        } else if (value.type === "details") {
          output = await this.git.details(repo.id, value.input.sha, signal);
        } else if (value.type === "conflict") {
          output = await this.git.conflict(repo.id, value.input.path, signal);
        } else {
          const size = vscode.workspace
            .getConfiguration("gitflowGraph", vscode.Uri.file(repo.id))
            .get("pageSize", 500);
          const pageSize = Math.min(1000, Math.max(1, Math.floor(size)));
          if (value.type === "history") {
            output = await this.git.history(
              repo.id,
              value.input.offset,
              pageSize,
              signal,
            );
          } else {
            await this.watch(repo.id);
            const snapshot = await this.git.snapshot(repo.id, pageSize, signal);
            signal.throwIfAborted();
            this.updateStatus(snapshot.status);
            output = snapshot;
          }
        }
      }
      reply = { id: value.id, ok: true, output };
    } catch (error) {
      if (signal.aborted) return;
      reply = {
        id: value.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    if (!signal.aborted) await this.panel.webview.postMessage(reply);
  }

  private initializeGitApi(): Promise<void> {
    if (this.gitApiInitialization) return this.gitApiInitialization;
    this.gitApiInitialization = (async () => {
      const extension =
        vscode.extensions.getExtension<GitExtension>("vscode.git");
      if (!extension) return;
      const git = await extension.activate();
      if (this.lifetime.signal.aborted) return;
      const bind = () => {
        for (const subscription of this.gitApiSubscriptions)
          subscription.dispose();
        this.gitApiSubscriptions = [];
        this.gitApi = git.enabled ? git.getAPI(1) : undefined;
        if (this.gitApi) {
          this.gitApiSubscriptions.push(
            this.gitApi.onDidOpenRepository(() => this.refresh()),
            this.gitApi.onDidCloseRepository(() => this.refresh()),
          );
        }
      };
      this.subscriptions.push(
        git.onDidChangeEnablement(() => {
          bind();
          this.refresh();
        }),
      );
      bind();
    })().catch((error: unknown) => {
      this.gitApiInitialization = undefined;
      throw error;
    });
    return this.gitApiInitialization;
  }

  private successMessage(mutation: Mutation): string {
    switch (mutation.action) {
      case "push":
        return mutation.setUpstream
          ? "Branch published & pushed with upstream set."
          : "Push is successful.";
      case "pull":
        return "Pull is successful.";
      case "commit":
        return mutation.amend
          ? "Commit amended successfully."
          : "Commit is successful.";
      case "revert":
        return `Revert of commit ${mutation.sha.slice(0, 7)} is successful.`;
      case "checkout":
        return `Switched to branch '${mutation.name}' successfully.`;
      case "checkoutCommit":
        return `Checked out commit ${mutation.sha.slice(0, 7)} successfully.`;
      case "branch":
        return `Branch '${mutation.name}' created successfully.`;
      case "createBranch":
        return `Created and checked out branch '${mutation.name}'.`;
      case "deleteBranch":
        return `Branch '${mutation.name}' deleted successfully.`;
      case "tag":
        return `Tag '${mutation.name}' created successfully.`;
      case "stash":
        return "Stash is successful.";
      case "stashPop":
        return "Pop stash is successful.";
      case "merge":
        return `Merged '${mutation.source}' into '${mutation.target}' successfully.`;
      case "resolve":
        return `Resolved and staged conflict in ${mutation.path}.`;
      case "discard":
        return `Discarded changes in ${mutation.path}.`;
      case "stageAll":
        return "Staged all changes successfully.";
      case "unstageAll":
        return "Unstaged all changes successfully.";
      case "stage":
        return `Staged ${mutation.path}.`;
      case "unstage":
        return `Unstaged ${mutation.path}.`;
    }
  }

  private async safeRepoFile(repo: string, filePath: string): Promise<string> {
    const root = await realpath(repo);
    const fullPath = resolve(root, filePath);
    const rel = relative(root, fullPath);
    if (!rel || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw new Error("Invalid repository file path.");
    }
    return fullPath;
  }

  private watch(repo: string): Promise<RepoWatcher> {
    const current = this.watched.get(repo);
    if (current) return current;
    const signal = this.lifetime.signal;
    const pending = this.git.watchPaths(repo, signal).then((paths) => {
      signal.throwIfAborted();
      return new RepoWatcher(paths, repo, () => {
        if (Date.now() < (this.suppressWatchUntil.get(repo) ?? 0)) return;
        this.refresh(repo);
      });
    });
    this.watched.set(repo, pending);
    void pending.catch(() => {
      if (this.watched.get(repo) === pending) this.watched.delete(repo);
    });
    return pending;
  }

  private release() {
    this.lifetime.abort();
    for (const subscription of this.subscriptions) subscription.dispose();
    for (const subscription of this.gitApiSubscriptions) subscription.dispose();
    for (const watcher of this.watched.values())
      void watcher.then(
        (item) => item.dispose(),
        () => undefined,
      );
    this.watched.clear();
  }

  dispose() {
    this.panel.dispose();
  }
}

type ReplySuccess = Extract<Reply, { ok: true }>["output"];

interface GitApi {
  repositories: readonly { rootUri: vscode.Uri }[];
  onDidOpenRepository: vscode.Event<unknown>;
  onDidCloseRepository: vscode.Event<unknown>;
}

interface GitExtension {
  enabled: boolean;
  onDidChangeEnablement: vscode.Event<boolean>;
  getAPI(version: 1): GitApi;
}
