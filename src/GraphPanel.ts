import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import { GitService } from "./git/GitService.js";
import { RepoWatcher } from "./git/RepoWatcher.js";
import {
  isRequest,
  type Repo,
  type Reply,
  type Status,
} from "./shared/messages.js";

export class GraphPanel implements vscode.Disposable {
  private readonly lifetime = new AbortController();
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly repos = new Map<string, Repo>();
  private readonly watched = new Map<string, Promise<RepoWatcher>>();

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
        const discovered = await Promise.all(
          folders.map(async ({ uri, name }) => {
            const id = await this.git.root(uri.fsPath, signal);
            return id ? { id, name } : null;
          }),
        );
        this.repos.clear();
        for (const repo of discovered) if (repo) this.repos.set(repo.id, repo);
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
        if (mutation.action === "commit" && mutation.amend) {
          const confirm = "Amend Commit";
          if (
            (await vscode.window.showWarningMessage(
              "Amending rewrites the current commit. Continue?",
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
        output = await this.git.mutate(repo.id, mutation, signal);
      } else {
        const repo = this.repos.get(value.input.repo);
        if (!repo) throw new Error("This repository is no longer available.");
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

  private watch(repo: string): Promise<RepoWatcher> {
    const current = this.watched.get(repo);
    if (current) return current;
    const signal = this.lifetime.signal;
    const pending = this.git.watchPaths(repo, signal).then((paths) => {
      signal.throwIfAborted();
      return new RepoWatcher(paths, repo, () => this.refresh(repo));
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
