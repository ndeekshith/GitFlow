import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { GitService } from "./GitService.js";

let repo: string | undefined;
afterEach(() => {
  if (repo) rmSync(repo, { recursive: true, force: true, maxRetries: 5 });
  repo = undefined;
});

it("reads an unborn branch, paginates history, and preserves rename paths", async () => {
  const cwd = (repo = mkdtempSync(join(tmpdir(), "gitflow-test-")));
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "--no-pager",
        "-c",
        "user.name=Test Author",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd, stdio: "pipe" },
    );
  git("init", "-b", "main");
  const service = new GitService(() => "git");
  const signal = new AbortController().signal;
  expect(await service.snapshot(cwd, 1, signal)).toMatchObject({
    commits: [],
    branches: [],
    nextOffset: null,
    status: { head: null, branch: "main" },
  });
  writeFileSync(join(cwd, "original name.txt"), "test");
  git("add", "--", "original name.txt");
  git("commit", "-m", "Root");
  git("commit", "--allow-empty", "-m", "Second");
  git("mv", "original name.txt", "renamed file.txt");
  writeFileSync(join(cwd, "untracked.txt"), "untracked");
  const first = await service.snapshot(cwd, 1, signal);
  const second = await service.history(cwd, 1, 1, signal);
  expect(first.nextOffset).toBe(1);
  expect(first.commits[0]).toMatchObject({
    subject: "Second",
    author: "Test Author",
    parents: [second.commits[0].sha],
  });
  expect(second).toMatchObject({
    nextOffset: null,
    commits: [{ subject: "Root", parents: [] }],
  });
  expect(first.branches).toMatchObject([
    { ref: "refs/heads/main", sha: first.commits[0].sha },
  ]);
  expect(first.status.files).toMatchObject([
    { path: "renamed file.txt", originalPath: "original name.txt", index: "R" },
    { path: "untracked.txt", kind: "untracked" },
  ]);
});

it("stages literal paths, unstages before the first commit, commits, amends, and branches", async () => {
  const cwd = (repo = mkdtempSync(join(tmpdir(), "gitflow-write-test-")));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" });
  git("init", "-b", "main");
  git("config", "user.name", "Test Author");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  const service = new GitService(() => "git");
  const signal = new AbortController().signal;
  const path = "[test].txt";
  writeFileSync(join(cwd, path), "test");
  writeFileSync(join(cwd, "t.txt"), "not staged");
  await service.mutate(cwd, { action: "stage", path }, signal);
  expect(git("diff", "--cached", "--name-only").toString().trim()).toBe(path);
  await service.mutate(cwd, { action: "unstage", path }, signal);
  expect(git("diff", "--cached", "--name-only").toString()).toBe("");
  await service.mutate(cwd, { action: "stage", path }, signal);
  await service.mutate(
    cwd,
    { action: "commit", message: "Initial\n\nBody", amend: false },
    signal,
  );
  await service.mutate(
    cwd,
    { action: "commit", message: "Amended", amend: true },
    signal,
  );
  const snapshot = await service.snapshot(cwd, 20, signal);
  expect(snapshot.commits.map(({ subject }) => subject)).toEqual(["Amended"]);
  const sha = snapshot.commits[0].sha;
  await service.mutate(
    cwd,
    { action: "branch", name: "feature/test", sha },
    signal,
  );
  expect(git("rev-parse", "refs/heads/feature/test").toString().trim()).toBe(
    sha,
  );
  await expect(
    service.mutate(cwd, { action: "branch", name: "bad..ref", sha }, signal),
  ).rejects.toThrow();
});

it("stages all, unstages all, discards tracked and untracked files, and reads statusOnly", async () => {
  const cwd = (repo = mkdtempSync(join(tmpdir(), "gitflow-bulk-test-")));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
  git("init", "-b", "main");
  git("config", "user.name", "Test Author");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  writeFileSync(join(cwd, "a.txt"), "one\n");
  writeFileSync(join(cwd, "b.txt"), "two\n");
  const service = new GitService(() => "git");
  const signal = new AbortController().signal;

  // Stage & unstage all on unborn HEAD
  await service.mutate(cwd, { action: "stageAll" }, signal);
  expect(git("diff", "--cached", "--name-only").trim().split("\n")).toEqual(["a.txt", "b.txt"]);
  await service.mutate(cwd, { action: "unstageAll" }, signal);
  expect(git("diff", "--cached", "--name-only").trim()).toBe("");

  await service.mutate(cwd, { action: "stageAll" }, signal);
  await service.mutate(cwd, { action: "commit", message: "Init", amend: false }, signal);

  // Modify tracked & add untracked
  writeFileSync(join(cwd, "a.txt"), "modified\n");
  writeFileSync(join(cwd, "c.txt"), "untracked\n");
  await service.mutate(cwd, { action: "stageAll" }, signal);
  let status = await service.statusOnly(cwd, signal);
  expect(status.files.every((f) => f.index !== ".")).toBe(true);
  await service.mutate(cwd, { action: "unstageAll" }, signal);
  status = await service.statusOnly(cwd, signal);
  expect(status.files.every((f) => f.worktree !== ".")).toBe(true);

  // Discard tracked and untracked
  await service.mutate(cwd, { action: "discard", path: "a.txt", kind: "tracked" }, signal);
  await service.mutate(cwd, { action: "discard", path: "c.txt", kind: "untracked" }, signal);
  status = await service.statusOnly(cwd, signal);
  expect(status.files).toEqual([]);
});

it("excludes internal agent checkpoint refs from snapshot and history", async () => {
  const cwd = (repo = mkdtempSync(join(tmpdir(), "gitflow-refs-test-")));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
  git("init", "-b", "main");
  git("config", "user.name", "Test Author");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("commit", "--allow-empty", "-m", "Real commit");

  // Create an orphan/shadow commit under refs/agents/... matching agent session checkpoints
  const tree = git("rev-parse", "HEAD^{tree}").trim();
  const shadowSha = git(
    "commit-tree",
    tree,
    "-m",
    "Agent host session test - baseline checkpoint",
  ).trim();
  git("update-ref", "refs/agents/test-session/checkpoints/turn/0", shadowSha);

  const service = new GitService(() => "git");
  const signal = new AbortController().signal;
  const snapshot = await service.snapshot(cwd, 50, signal);
  expect(snapshot.commits.map((c) => c.subject)).toEqual(["Real commit"]);

  // Create and checkout a new branch directly
  await service.mutate(cwd, { action: "createBranch", name: "feature/quick" }, signal);
  expect(git("branch", "--show-current").trim()).toBe("feature/quick");
});
