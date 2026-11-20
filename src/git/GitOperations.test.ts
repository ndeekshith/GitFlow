import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { GitService } from "./GitService.js";

let directory = "";
afterEach(() => {
  if (directory)
    rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  directory = "";
});

it("switches branches, refuses unsafe merges, and resolves a real merge conflict", async () => {
  const cwd = (directory = mkdtempSync(join(tmpdir(), "gitflow-merge-")));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
  git("init", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  writeFileSync(join(cwd, "conflict.txt"), "base\n");
  git("add", "conflict.txt");
  git("commit", "-m", "Base");
  git("switch", "-c", "feature");
  writeFileSync(join(cwd, "conflict.txt"), "feature\n");
  git("commit", "-am", "Feature");
  const service = new GitService(() => "git");
  const signal = new AbortController().signal;
  await service.mutate(cwd, { action: "checkout", name: "main" }, signal);
  writeFileSync(join(cwd, "conflict.txt"), "main\n");
  await expect(
    service.mutate(
      cwd,
      { action: "merge", source: "feature", target: "main" },
      signal,
    ),
  ).rejects.toThrow("Commit or stash");
  git("commit", "-am", "Main");
  const sha = git("rev-parse", "HEAD").trim();
  const details = await service.details(cwd, sha, signal);
  expect(details.author).toBe("Test <test@example.invalid>");
  expect(details.message.trimEnd()).toBe("Main");
  expect(details.diff).toContain("conflict.txt");
  expect(details.diff).toContain("+main");
  git("switch", "feature");
  await expect(
    service.mutate(
      cwd,
      { action: "merge", source: "feature", target: "main" },
      signal,
    ),
  ).rejects.toThrow();
  expect(git("branch", "--show-current").trim()).toBe("main");
  const conflict = await service.conflict(cwd, "conflict.txt", signal);
  expect(conflict.content).toContain("<<<<<<<");
  writeFileSync(join(cwd, "conflict.txt"), "changed elsewhere\n");
  await expect(
    service.mutate(
      cwd,
      {
        action: "resolve",
        path: conflict.path,
        content: "resolved\n",
        revision: conflict.revision,
      },
      signal,
    ),
  ).rejects.toThrow("changed since");
  const latest = await service.conflict(cwd, "conflict.txt", signal);
  await service.mutate(
    cwd,
    {
      action: "resolve",
      path: latest.path,
      content: "resolved\n",
      revision: latest.revision,
    },
    signal,
  );
  expect(readFileSync(join(cwd, "conflict.txt"), "utf8")).toBe("resolved\n");
  expect(git("diff", "--name-only", "--diff-filter=U")).toBe("");
  expect(git("diff", "--cached", "--name-only")).toContain("conflict.txt");
});

it("pushes only the current branch to its upstream and safely deletes branches", async () => {
  const root = (directory = mkdtempSync(join(tmpdir(), "gitflow-push-")));
  const cwd = join(root, "work");
  const remote = join(root, "remote.git");
  execFileSync("git", ["init", "--bare", remote], { stdio: "pipe" });
  execFileSync("git", ["init", "-b", "main", cwd], { stdio: "pipe" });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("commit", "--allow-empty", "-m", "Initial");
  git("remote", "add", "origin", remote);
  const service = new GitService(() => "git");
  const signal = new AbortController().signal;
  await expect(
    service.mutate(cwd, { action: "push" }, signal),
  ).rejects.toThrow();
  git("push", "-u", "origin", "main");
  git("branch", "extra");
  git("config", "push.default", "matching");
  git("commit", "--allow-empty", "-m", "Next");
  await service.mutate(cwd, { action: "push" }, signal);
  expect(
    execFileSync("git", ["--git-dir", remote, "rev-parse", "refs/heads/main"])
      .toString()
      .trim(),
  ).toBe(git("rev-parse", "HEAD").trim());
  expect(() =>
    execFileSync(
      "git",
      ["--git-dir", remote, "rev-parse", "--verify", "refs/heads/extra"],
      { stdio: "pipe" },
    ),
  ).toThrow();
  const other = join(root, "other");
  execFileSync("git", ["clone", "--branch", "main", remote, other], {
    stdio: "pipe",
  });
  const otherGit = (...args: string[]) =>
    execFileSync("git", args, { cwd: other, stdio: "pipe" });
  otherGit("config", "user.name", "Test");
  otherGit("config", "user.email", "test@example.invalid");
  otherGit("config", "commit.gpgsign", "false");
  otherGit("commit", "--allow-empty", "-m", "Remote");
  otherGit("push");
  await service.mutate(cwd, { action: "pull" }, signal);
  expect(git("log", "-1", "--format=%s").trim()).toBe("Remote");
  await service.mutate(cwd, { action: "deleteBranch", name: "extra" }, signal);
  expect(git("branch", "--list", "extra")).toBe("");
});
