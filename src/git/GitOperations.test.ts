import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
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

  // Create and checkout a new branch without upstream, commit, and push with setUpstream
  await service.mutate(cwd, { action: "createBranch", name: "feature/upstream-auto" }, signal);
  git("commit", "--allow-empty", "-m", "Feature commit");
  await service.mutate(cwd, { action: "push", setUpstream: true }, signal);
  expect(
    execFileSync("git", [
      "--git-dir",
      remote,
      "rev-parse",
      "refs/heads/feature/upstream-auto",
    ])
      .toString()
      .trim(),
  ).toBe(git("rev-parse", "HEAD").trim());
  expect(git("config", "--get", "branch.feature/upstream-auto.remote").trim()).toBe("origin");
  expect(git("config", "--get", "branch.feature/upstream-auto.merge").trim()).toBe(
    "refs/heads/feature/upstream-auto",
  );
});

it("reverts standard commits and merge commits", async () => {
  const cwd = (directory = mkdtempSync(join(tmpdir(), "gitflow-revert-")));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
  git("init", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  writeFileSync(join(cwd, "file.txt"), "base\n");
  git("add", "file.txt");
  git("commit", "-m", "Base");

  writeFileSync(join(cwd, "file.txt"), "change\n");
  git("commit", "-am", "Change");
  const changeSha = git("rev-parse", "HEAD").trim();

  const service = new GitService(() => "git");
  const signal = new AbortController().signal;

  // Revert normal commit
  await service.mutate(cwd, { action: "revert", sha: changeSha }, signal);
  expect(readFileSync(join(cwd, "file.txt"), "utf8")).toBe("base\n");
  expect(git("log", "-1", "--format=%s").trim()).toBe('Revert "Change"');

  // Create merge commit and revert it cleanly via -m 1
  git("switch", "-c", "feat");
  writeFileSync(join(cwd, "feat.txt"), "feature\n");
  git("add", "feat.txt");
  git("commit", "-m", "Feature");
  git("switch", "main");
  git("merge", "--no-ff", "feat", "-m", "Merge feat");
  const mergeSha = git("rev-parse", "HEAD").trim();

  await service.mutate(cwd, { action: "revert", sha: mergeSha }, signal);
  expect(git("log", "-1", "--format=%s").trim()).toBe('Revert "Merge feat"');
});

it("provides credentials via GIT_ASKPASS when remote requires authentication", async () => {
  const cwd = (directory = mkdtempSync(join(tmpdir(), "gitflow-askpass-")));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "pipe" }).toString();
  git("init", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("commit", "--allow-empty", "-m", "Init");

  const receivedAuth: string[] = [];
  const server = createServer((req, res) => {
    receivedAuth.push(req.headers.authorization ?? "");
    res.writeHead(401, { "WWW-Authenticate": 'Basic realm="GitFlow"' });
    res.end("Unauthorized");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    git("remote", "add", "origin", `http://127.0.0.1:${port}/repo.git`);
    git("config", "branch.main.remote", "origin");
    git("config", "branch.main.merge", "refs/heads/main");

    const prompts: string[] = [];
    const service = new GitService(
      () => "git",
      async (prompt) => {
        prompts.push(prompt);
        return /username/i.test(prompt) ? "test-user" : "test-secret";
      },
    );
    await expect(
      service.mutate(cwd, { action: "pull" }, new AbortController().signal),
    ).rejects.toThrow();

    expect(prompts.length).toBeGreaterThanOrEqual(2);
    const expectedHeader = `Basic ${Buffer.from("test-user:test-secret").toString("base64")}`;
    expect(receivedAuth).toContain(expectedHeader);
  } finally {
    server.close();
  }
});
