import { create } from "zustand";
import type {
  HostMessage,
  Mutation,
  Operations,
  Repo,
  Snapshot,
} from "../../src/shared/messages";

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const vscode = acquireVsCodeApi();
const pending = new Map<
  string,
  (reply: Exclude<HostMessage, { type: "refresh" }>) => void
>();
let sequence = 0;

export function request<K extends keyof Operations>(
  type: K,
  input: Operations[K]["input"],
): Promise<Operations[K]["output"]> {
  const id = String(++sequence);
  return new Promise((resolve, reject) => {
    pending.set(id, (reply) => {
      if (reply.ok) resolve(reply.output as Operations[K]["output"]);
      else reject(new Error(reply.error));
    });
    vscode.postMessage({ id, type, input });
  });
}

interface State {
  repos: Repo[];
  repo: string;
  data?: Snapshot;
  busy: boolean;
  paging: boolean;
  writing: boolean;
  error?: string;
  notice?: string;
  refresh: () => Promise<void>;
  selectRepo: (repo: string) => Promise<void>;
  refreshStatus: (repo?: string) => Promise<void>;
  more: () => Promise<void>;
  mutate: (mutation: Mutation) => Promise<boolean>;
  openFile: (path: string) => Promise<void>;
  openDiff: (path: string, staged: boolean) => Promise<void>;
  terminal: () => Promise<void>;
  dismiss: () => void;
  dismissNotice: () => void;
}

function successText(mutation: Mutation): string {
  switch (mutation.action) {
    case "push":
      return mutation.setUpstream
        ? "Branch published & pushed with upstream set."
        : "Push is successful.";
    case "pull":
      return "Pull is successful.";
    case "commit":
      return mutation.amend ? "Commit amended successfully." : "Commit is successful.";
    case "revert":
      return `Revert of ${mutation.sha.slice(0, 7)} is successful.`;
    case "checkout":
      return `Switched to branch '${mutation.name}' successfully.`;
    case "checkoutCommit":
      return `Checked out commit ${mutation.sha.slice(0, 7)} successfully.`;
    case "branch":
      return `Branch '${mutation.name}' created successfully.`;
    case "createBranch":
      return `Created and checked out '${mutation.name}'.`;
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
      return `Resolved conflict in ${mutation.path}.`;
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

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

const WORKING_TREE_ACTIONS = new Set<Mutation["action"]>([
  "stage",
  "unstage",
  "stageAll",
  "unstageAll",
  "discard",
]);

let generation = 0;
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export const useStore = create<State>((set, get) => ({
  repos: [],
  repo: "",
  busy: true,
  paging: false,
  writing: false,
  async refresh() {
    const ticket = ++generation;
    set({ busy: true, paging: false, error: undefined });
    try {
      const repos = await request("repos", null);
      if (ticket !== generation) return;
      const repo = repos.find(({ id }) => id === get().repo) ?? repos[0];
      set({ repos });
      if (repo) await get().selectRepo(repo.id);
      else set({ repo: "", data: undefined, busy: false });
    } catch (error) {
      if (ticket === generation) set({ error: errorText(error), busy: false });
    }
  },
  async selectRepo(repo) {
    const ticket = ++generation;
    set({
      repo,
      busy: true,
      paging: false,
      error: undefined,
      data: get().repo === repo ? get().data : undefined,
    });
    try {
      const data = await request("snapshot", { repo });
      if (ticket === generation) set({ data, busy: false });
    } catch (error) {
      if (ticket === generation) set({ error: errorText(error), busy: false });
    }
  },
  async refreshStatus(targetRepo) {
    const repo = targetRepo ?? get().repo;
    if (!repo) return;
    try {
      const status = await request("status", { repo });
      const current = get().data;
      if (get().repo === repo && current) {
        set({ data: { ...current, status } });
      }
    } catch (error) {
      if (get().repo === repo) set({ error: errorText(error) });
    }
  },
  async more() {
    const { data, repo, busy, paging } = get();
    if (!data || data.nextOffset === null || busy || paging) return;
    const ticket = generation;
    set({ paging: true, error: undefined });
    try {
      const next = await request("history", { repo, offset: data.nextOffset });
      if (ticket === generation)
        set({
          paging: false,
          data: {
            ...data,
            nextOffset: next.nextOffset,
            commits: [...data.commits, ...next.commits],
          },
        });
    } catch (error) {
      if (ticket === generation)
        set({ error: errorText(error), paging: false });
    }
  },
  async mutate(mutation) {
    const { repo, busy, writing } = get();
    if (!repo || busy || writing) return false;
    set({ writing: true, error: undefined });
    try {
      const applied = await request("mutate", { repo, mutation });
      if (applied && repo === get().repo) {
        if (WORKING_TREE_ACTIONS.has(mutation.action)) {
          await get().refreshStatus(repo);
        } else {
          await get().selectRepo(repo);
        }
        clearTimeout(noticeTimer);
        set({ notice: successText(mutation) });
        noticeTimer = setTimeout(() => {
          set({ notice: undefined });
        }, 3500);
      }
      return applied;
    } catch (error) {
      const message = errorText(error);
      if (repo === get().repo) {
        try {
          if (WORKING_TREE_ACTIONS.has(mutation.action)) {
            await get().refreshStatus(repo);
            if (repo === get().repo) set({ error: message });
          } else {
            const data = await request("snapshot", { repo });
            if (repo === get().repo) set({ data, error: message });
          }
        } catch (refreshError) {
          set({
            error: `${message}\nRefresh failed: ${errorText(refreshError)}`,
          });
        }
      } else {
        set({ error: message });
      }
      return false;
    } finally {
      set({ writing: false });
    }
  },
  async openFile(path) {
    const repo = get().repo;
    if (!repo) return;
    try {
      await request("openFile", { repo, path });
    } catch (error) {
      set({ error: errorText(error) });
    }
  },
  async openDiff(path, staged) {
    const repo = get().repo;
    if (!repo) return;
    try {
      await request("openDiff", { repo, path, staged });
    } catch (error) {
      set({ error: errorText(error) });
    }
  },
  async terminal() {
    try {
      await request("terminal", { repo: get().repo });
    } catch (error) {
      set({ error: errorText(error) });
    }
  },
  dismiss: () => set({ error: undefined }),
  dismissNotice: () => {
    clearTimeout(noticeTimer);
    set({ notice: undefined });
  },
}));

window.addEventListener("message", ({ data }: MessageEvent<HostMessage>) => {
  if ("type" in data) {
    const store = useStore.getState();
    if (store.writing) return;
    if (!data.repo) void store.refresh();
    else if (data.repo === store.repo) void store.selectRepo(store.repo);
    return;
  }
  const callback = pending.get(data.id);
  pending.delete(data.id);
  callback?.(data);
});
