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

export type Mutation =
  | { action: "stage" | "unstage"; path: string }
  | { action: "commit"; message: string; amend: boolean }
  | { action: "branch"; name: string; sha: string };

export interface Operations {
  repos: { input: null; output: Repo[] };
  snapshot: { input: { repo: string }; output: Snapshot };
  history: { input: { repo: string; offset: number }; output: Page };
  mutate: { input: { repo: string; mutation: Mutation }; output: boolean };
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
  return (
    value.type === "snapshot" ||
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
  switch (value.action) {
    case "stage":
    case "unstage":
      return "path" in value && text(value.path);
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
    default:
      return false;
  }
}
