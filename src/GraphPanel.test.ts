import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  folders: [] as { uri: { scheme: string; fsPath: string }; name: string }[],
  git: undefined as unknown,
}));

vi.mock("vscode", () => ({
  Uri: { joinPath: () => ({}), file: (fsPath: string) => ({ fsPath }) },
  workspace: {
    get workspaceFolders() {
      return state.folders;
    },
    onDidChangeWorkspaceFolders: () => ({ dispose() {} }),
    onDidChangeConfiguration: () => ({ dispose() {} }),
  },
  extensions: {
    getExtension: () => state.git,
  },
}));

import { join } from "node:path";
import type * as vscode from "vscode";
import { GraphPanel } from "./GraphPanel.js";
import type { GitService } from "./git/GitService.js";

beforeEach(() => {
  state.folders = [];
  state.git = undefined;
});

it("discovers nested repositories and refreshes when Git opens or closes one", async () => {
  const workspace = join("workspace", "project");
  const nested = join(workspace, "api");
  state.folders = [
    { uri: { scheme: "file", fsPath: workspace }, name: "project" },
  ];
  const listeners: (() => void)[] = [];
  const api = {
    repositories: [{ rootUri: { scheme: "file", fsPath: nested } }],
    onDidOpenRepository: (listener: () => void) => {
      listeners.push(listener);
      return { dispose() {} };
    },
    onDidCloseRepository: (listener: () => void) => {
      listeners.push(listener);
      return { dispose() {} };
    },
  };
  state.git = {
    activate: async () => ({
      enabled: true,
      getAPI: () => api,
      onDidChangeEnablement: () => ({ dispose() {} }),
    }),
  };
  let receive: (value: unknown) => Promise<void> = async () => {};
  const postMessage = vi.fn(async () => true);
  const panel = {
    webview: {
      asWebviewUri: () => "",
      cspSource: "",
      onDidReceiveMessage: (listener: typeof receive) => {
        receive = listener;
        return { dispose() {} };
      },
      postMessage,
      html: "",
    },
    onDidDispose: () => ({ dispose() {} }),
  };
  new GraphPanel(
    panel as unknown as vscode.WebviewPanel,
    {} as vscode.Uri,
    { root: async () => null } as unknown as GitService,
    () => {},
    () => {},
  );
  await receive({ id: "1", type: "repos", input: null });
  expect(postMessage).toHaveBeenCalledWith({
    id: "1",
    ok: true,
    output: [{ id: nested, name: "project/api" }],
  });
  listeners[0]();
  listeners[1]();
  expect(postMessage).toHaveBeenCalledWith({ type: "refresh", repo: undefined });
  expect(postMessage).toHaveBeenCalledTimes(3);
});
