import { basename, dirname, isAbsolute, relative, sep } from "node:path";
import * as vscode from "vscode";

export class RepoWatcher implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[] = [];
  private timer?: ReturnType<typeof setTimeout>;

  constructor(paths: string[], repo: string, refresh: () => void) {
    const schedule = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(refresh, 300);
    };
    for (const path of paths) {
      const name = basename(path);
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(
          vscode.Uri.file(dirname(path)),
          name === "refs" ? "refs/**" : name,
        ),
      );
      this.subscriptions.push(
        watcher,
        watcher.onDidChange(schedule),
        watcher.onDidCreate(schedule),
        watcher.onDidDelete(schedule),
      );
    }
    this.subscriptions.push(
      vscode.workspace.onDidSaveTextDocument((document) => {
        if (document.uri.scheme !== "file") return;
        const path = relative(repo, document.uri.fsPath);
        if (!isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`))
          schedule();
      }),
    );
  }

  dispose() {
    clearTimeout(this.timer);
    for (const subscription of this.subscriptions) subscription.dispose();
  }
}
