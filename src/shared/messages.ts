export interface Commit {
  sha: string;
  parents: string[];
  author: string;
  date: string;
  subject: string;
}

export interface Branch {
  name: string;
  ref: string;
  sha: string;
  upstream: string;
  ahead: number;
  behind: number;
  remote: boolean;
}

export interface WorkingFile {
  path: string;
  originalPath?: string;
  index: string;
  worktree: string;
  kind: "tracked" | "untracked" | "conflict";
}

export interface Status {
  head: string | null;
  branch: string | null;
  ahead: number;
  behind: number;
  files: WorkingFile[];
}

export interface Repo {
  id: string;
  name: string;
}

export interface Page {
  commits: Commit[];
  nextOffset: number | null;
}

export interface Snapshot extends Page {
  status: Status;
  branches: Branch[];
}

export interface CommitDetails {
  author: string;
  committer: string;
  date: string;
  commitDate: string;
  parents: string[];
  message: string;
  diff: string;
}

export interface ConflictContents {
  path: string;
  content: string;
  revision: string;
}

export type Mutation =
  | { action: "stage" | "unstage"; path: string; originalPath?: string }
  | { action: "stageAll" | "unstageAll" }
  | {
      action: "discard";
      path: string;
      kind?: "tracked" | "untracked" | "conflict";
      originalPath?: string;
    }
  | { action: "commit"; message: string; amend: boolean }
  | { action: "branch"; name: string; sha: string }
  | { action: "createBranch"; name: string }
  | { action: "checkout" | "deleteBranch"; name: string }
  | { action: "checkoutCommit"; sha: string }
  | { action: "tag"; name: string; sha: string }
  | { action: "stash"; message?: string }
  | { action: "stashPop" }
  | { action: "revert"; sha: string }
  | { action: "push"; setUpstream?: boolean }
  | { action: "pull" }
  | { action: "merge"; source: string; target: string }
  | { action: "resolve"; path: string; content: string; revision: string };

export interface Operations {
  repos: { input: null; output: Repo[] };
  snapshot: { input: { repo: string }; output: Snapshot };
  status: { input: { repo: string }; output: Status };
  history: { input: { repo: string; offset: number }; output: Page };
  mutate: { input: { repo: string; mutation: Mutation }; output: boolean };
  details: { input: { repo: string; sha: string }; output: CommitDetails };
  conflict: { input: { repo: string; path: string }; output: ConflictContents };
  openFile: { input: { repo: string; path: string }; output: boolean };
  openDiff: {
    input: { repo: string; path: string; staged: boolean };
    output: boolean;
  };
  terminal: { input: { repo: string }; output: boolean };
}

export type Request<K extends keyof Operations = keyof Operations> = {
  [T in K]: { id: string; type: T; input: Operations[T]["input"] };
}[K];

export type Reply<K extends keyof Operations = keyof Operations> =
  | { id: string; ok: true; output: Operations[K]["output"] }
  | { id: string; ok: false; error: string };

export type HostMessage = Reply | { type: "refresh"; repo?: string };

export function isRequest(value: unknown): value is Request {
  if (
    !value ||
    typeof value !== "object" ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !("type" in value) ||
    !("input" in value)
  ) {
    return false;
  }
  if (value.type === "repos") return value.input === null;
  const input = value.input;
  if (
    !input ||
    typeof input !== "object" ||
    !("repo" in input) ||
    typeof input.repo !== "string"
  )
    return false;
  if (value.type === "mutate")
    return "mutation" in input && isMutation(input.mutation);
  if (value.type === "details")
    return (
      "sha" in input &&
      typeof input.sha === "string" &&
      /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(input.sha)
    );
  if (value.type === "conflict" || value.type === "openFile")
    return (
      "path" in input &&
      typeof input.path === "string" &&
      input.path.length > 0 &&
      !input.path.includes("\0")
    );
  if (value.type === "openDiff")
    return (
      "path" in input &&
      typeof input.path === "string" &&
      input.path.length > 0 &&
      !input.path.includes("\0") &&
      "staged" in input &&
      typeof input.staged === "boolean"
    );
  return (
    value.type === "terminal" ||
    value.type === "snapshot" ||
    value.type === "status" ||
    (value.type === "history" &&
      "offset" in input &&
      typeof input.offset === "number" &&
      Number.isSafeInteger(input.offset) &&
      input.offset >= 0)
  );
}

function isMutation(value: unknown): value is Mutation {
  if (!value || typeof value !== "object" || !("action" in value)) return false;
  const text = (field: unknown) =>
    typeof field === "string" && field.length > 0 && !field.includes("\0");
  const optText = (field: unknown) =>
    field === undefined || text(field);
  switch (value.action) {
    case "stage":
    case "unstage":
      return (
        "path" in value &&
        text(value.path) &&
        optText((value as { originalPath?: unknown }).originalPath)
      );
    case "stageAll":
    case "unstageAll":
      return true;
    case "discard":
      return (
        "path" in value &&
        text(value.path) &&
        optText((value as { originalPath?: unknown }).originalPath)
      );
    case "commit":
      return (
        "message" in value &&
        text(value.message) &&
        "amend" in value &&
        typeof value.amend === "boolean"
      );
    case "branch":
      return (
        "name" in value &&
        text(value.name) &&
        "sha" in value &&
        typeof value.sha === "string" &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.sha)
      );
    case "createBranch":
    case "checkout":
    case "deleteBranch":
      return "name" in value && text(value.name);
    case "checkoutCommit":
      return (
        "sha" in value &&
        typeof value.sha === "string" &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.sha)
      );
    case "tag":
      return (
        "name" in value &&
        text(value.name) &&
        "sha" in value &&
        typeof value.sha === "string" &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.sha)
      );
    case "stash":
      return !("message" in value) || typeof value.message === "string";
    case "stashPop":
      return true;
    case "revert":
      return (
        "sha" in value &&
        typeof value.sha === "string" &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.sha)
      );
    case "push":
      return (
        !("setUpstream" in value) ||
        typeof (value as { setUpstream?: unknown }).setUpstream === "boolean"
      );
    case "pull":
      return true;
    case "merge":
      return (
        "source" in value &&
        text(value.source) &&
        "target" in value &&
        text(value.target)
      );
    case "resolve":
      return (
        "path" in value &&
        text(value.path) &&
        "content" in value &&
        typeof value.content === "string" &&
        !value.content.includes("\0") &&
        "revision" in value &&
        typeof value.revision === "string" &&
        /^[a-f0-9]{64}$/.test(value.revision)
      );
    default:
      return false;
  }
}
