import * as vscode from "vscode";
import { GraphPanel } from "./GraphPanel.js";
import { GitService } from "./git/GitService.js";
import type { Status } from "./shared/messages.js";

export function activate(context: vscode.ExtensionContext) {
  const askCredential = async (prompt: string): Promise<string | undefined> => {
    if (/github\.com/i.test(prompt)) {
      try {
        const session = await vscode.authentication.getSession(
          "github",
          ["repo"],
          { createIfNone: true },
        );
        if (session) {
          return /username/i.test(prompt)
            ? "x-access-token"
            : session.accessToken;
        }
      } catch {
        // Fall back to InputBox if GitHub auth is unavailable or declined
      }
    }
    return vscode.window.showInputBox({
      prompt: prompt.replace(/:\s*$/, ""),
      password: /password|token|passphrase/i.test(prompt),
      ignoreFocusOut: true,
    });
  };

  const git = new GitService(
    () => vscode.workspace.getConfiguration("gitflowGraph").get("gitPath", "git"),
    askCredential,
  );
  const statusBar = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    80,
  );
  statusBar.command = "gitflowGraph.open";
  statusBar.tooltip = "Open GitFlow Graph";
  const updateStatus = (status?: Status) => {
    const text =
      status?.branch ??
      (status?.head ? status.head.slice(0, 8) : "GitFlow Graph");
    const counts =
      status && (status.ahead || status.behind)
        ? `  ↑${status.ahead} ↓${status.behind}`
        : "";
    statusBar.text = `$(git-branch) ${text}${counts}`;
  };
  updateStatus();
  statusBar.show();
  let graph: GraphPanel | undefined;
  const open = () => {
    if (graph) {
      graph.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      "gitflowGraph",
      "GitFlow Graph",
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(
            context.extensionUri,
            "dist",
            "webview",
            "assets",
          ),
          vscode.Uri.joinPath(context.extensionUri, "media"),
        ],
      },
    );
    panel.iconPath = vscode.Uri.joinPath(context.extensionUri, "media", "icon.svg");
    graph = new GraphPanel(
      panel,
      context.extensionUri,
      git,
      updateStatus,
      () => {
        graph = undefined;
      },
    );
  };
  context.subscriptions.push(
    statusBar,
    vscode.commands.registerCommand("gitflowGraph.open", open),
    vscode.commands.registerCommand("gitflowGraph.refresh", () =>
      graph ? graph.refresh() : open(),
    ),
    { dispose: () => graph?.dispose() },
  );
}
