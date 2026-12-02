import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type {
  CommitDetails,
  ConflictContents,
  Mutation,
  Page,
  Snapshot,
  Status,
} from "../shared/messages.js";
import { parseBranches, parseLog, parseStatus } from "./parsers.js";

class GitError extends Error {
  constructor(
    readonly stderr: string,
    code: number | null,
  ) {
    super(
      stderr.includes("index.lock")
        ? "Git could not lock the index. Wait for other Git operations to finish, then retry."
        : stderr.trim() || `Git exited with code ${code ?? "unknown"}.`,
    );
  }
}

export type CredentialPrompt = (prompt: string) => Promise<string | undefined>;

export class GitService {
  private readonly queue = new Map<string, Promise<void>>();

  constructor(
    private readonly executable: () => string,
    private readonly askCredential?: CredentialPrompt,
  ) {}

  private run(
    cwd: string,
    args: string[],
    signal: AbortSignal,
    input?: string,
    extraEnv?: Record<string, string>,
  ): Promise<string> {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const child = spawn(this.executable(), ["--no-pager", ...args], {
        cwd,
        signal,
        windowsHide: true,
        shell: false,
        env: {
          ...process.env,
          LC_ALL: "C",
          GIT_TERMINAL_PROMPT: "0",
          GIT_OPTIONAL_LOCKS: "0",
          ...extraEnv,
        },
      });
      let output = "";
      let stderr = "";
      let failure: Error | undefined;
      child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
        output += chunk;
      });
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
        stderr += chunk;
      });
      child.stdin.on("error", (error: NodeJS.ErrnoException) => {
        if (error.code !== "EPIPE") failure = error;
      });
      child.stdin.end(input);
      child.once("error", (error: NodeJS.ErrnoException) => {
        failure =
          error.code === "ENOENT"
            ? new Error(
                "Git could not be started. Install Git or check gitflowGraph.gitPath.",
              )
            : error;
      });
      child.once("close", (code) => {
        if (failure) reject(failure);
        else if (code !== 0) reject(new GitError(stderr || output, code));
        else resolve(output);
      });
    });
  }

  async root(folder: string, signal: AbortSignal): Promise<string | null> {
    try {
      return (
        await this.run(folder, ["rev-parse", "--show-toplevel"], signal)
      ).replace(/\r?\n$/, "");
    } catch (error) {
      if (
        error instanceof GitError &&
        error.stderr.includes("not a git repository")
      )
        return null;
      throw error;
    }
  }

  private queued<T>(
    repo: string,
    signal: AbortSignal,
    action: () => Promise<T>,
  ): Promise<T> {
    const result = (this.queue.get(repo) ?? Promise.resolve()).then(() => {
      signal.throwIfAborted();
      return action();
    });
    const tail = result.then(
      () => undefined,
      () => undefined,
    );
    this.queue.set(repo, tail);
    void tail.then(() => {
      if (this.queue.get(repo) === tail) this.queue.delete(repo);
    });
    return result;
  }

  private async page(
    repo: string,
    offset: number,
    size: number,
    signal: AbortSignal,
  ): Promise<Page> {
    const commits = parseLog(
      await this.run(
        repo,
        [
          "log",
          "--topo-order",
          "--branches",
          "--remotes",
          "--tags",
          "--parents",
          "--no-show-signature",
          "--no-notes",
          "--no-decorate",
          "--no-color",
          "--no-patch",
          "--encoding=UTF-8",
          `--skip=${offset}`,
          `--max-count=${size + 1}`,
          "-z",
          "--format=tformat:%H%x00%P%x00%an%x00%aI%x00%s",
          "--",
        ],
        signal,
      ),
    );
    return {
      commits: commits.slice(0, size),
      nextOffset: commits.length > size ? offset + size : null,
    };
  }

  history(
    repo: string,
    offset: number,
    size: number,
    signal: AbortSignal,
  ): Promise<Page> {
    return this.queued(repo, signal, () =>
      this.page(repo, offset, size, signal),
    );
  }

  details(
    repo: string,
    sha: string,
    signal: AbortSignal,
  ): Promise<CommitDetails> {
    return this.queued(repo, signal, async () => {
      if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha))
        throw new Error("Invalid commit ID.");
      const [metadata, diff] = await Promise.all([
        this.run(
          repo,
          [
            "show",
            "-s",
            "--no-show-signature",
            "--format=%an <%ae>%x00%cn <%ce>%x00%aI%x00%cI%x00%P%x00%B",
            sha,
            "--",
          ],
          signal,
        ),
        this.run(
          repo,
          [
            "show",
            "--first-parent",
            "-m",
            "--format=",
            "--stat",
            "--patch",
            "--no-color",
            "--no-ext-diff",
            "--no-textconv",
            sha,
            "--",
          ],
          signal,
        ),
      ]);
      const [author, committer, date, commitDate, parents, message] =
        metadata.split("\0");
      if (message === undefined)
        throw new Error("Unexpected Git commit format.");
      return {
        author,
        committer,
        date,
        commitDate,
        parents: parents ? parents.split(" ") : [],
        message: message.replace(/\n$/, ""),
        diff,
      };
    });
  }

  private async conflictFile(
    repo: string,
    path: string,
    signal: AbortSignal,
  ): Promise<{ fullPath: string; content: string; revision: string }> {
    const status = parseStatus(
      await this.run(
        repo,
        ["status", "--porcelain=v2", "-z", "--untracked-files=all"],
        signal,
      ),
    );
    if (
      !status.files.some(
        (file) => file.kind === "conflict" && file.path === path,
      )
    )
      throw new Error("This file is no longer conflicted.");
    const root = await realpath(repo);
    const fullPath = resolve(root, path);
    const rel = relative(root, fullPath);
    if (!rel || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
      throw new Error("Invalid conflict file path.");
    const parent = await realpath(dirname(fullPath));
    const parentRel = relative(root, parent);
    if (
      parentRel === ".." ||
      parentRel.startsWith(`..${sep}`) ||
      isAbsolute(parentRel)
    )
      throw new Error("The conflict file is outside the repository.");
    if (!(await lstat(fullPath)).isFile())
      throw new Error("Only regular text files can be resolved in the editor.");
    const handle = await open(fullPath, "r");
    try {
      const bytes = await handle.readFile();
      if (bytes.includes(0))
        throw new Error("Binary conflicts cannot be edited here.");
      let content: string;
      try {
        content = new TextDecoder("utf-8", {
          fatal: true,
          ignoreBOM: true,
        }).decode(bytes);
      } catch {
        throw new Error("Only UTF-8 text conflicts can be edited here.");
      }
      return {
        fullPath,
        content,
        revision: createHash("sha256").update(bytes).digest("hex"),
      };
    } finally {
      await handle.close();
    }
  }

  conflict(
    repo: string,
    path: string,
    signal: AbortSignal,
  ): Promise<ConflictContents> {
    return this.queued(repo, signal, async () => {
      const { content, revision } = await this.conflictFile(repo, path, signal);
      return { path, content, revision };
    });
  }

  private async fetchStatus(repo: string, signal: AbortSignal): Promise<Status> {
    return parseStatus(
      await this.run(
        repo,
        [
          "status",
          "--porcelain=v2",
          "--branch",
          "-z",
          "--untracked-files=all",
        ],
        signal,
      ),
    );
  }

  statusOnly(repo: string, signal: AbortSignal): Promise<Status> {
    return this.queued(repo, signal, () => this.fetchStatus(repo, signal));
  }

  snapshot(repo: string, size: number, signal: AbortSignal): Promise<Snapshot> {
    return this.queued(repo, signal, async () => {
      const [status, branchesRaw, history] = await Promise.all([
        this.fetchStatus(repo, signal),
        this.run(
          repo,
          [
            "for-each-ref",
            "--sort=refname",
            "--format=%(refname)%00%(objectname)%00%(upstream:short)%00%(upstream:track)%00%(symref)",
            "refs/heads",
            "refs/remotes",
          ],
          signal,
        ),
        this.page(repo, 0, size, signal),
      ]);
      const branches = parseBranches(branchesRaw);
      return { status, branches, ...history };
    });
  }

  mutate(
    repo: string,
    mutation: Mutation,
    signal: AbortSignal,
  ): Promise<boolean> {
    return this.queued(repo, signal, async () => {
      switch (mutation.action) {
        case "stage": {
          const paths = mutation.originalPath
            ? [mutation.path, mutation.originalPath]
            : [mutation.path];
          await this.run(
            repo,
            ["--literal-pathspecs", "add", "-A", "--", ...paths],
            signal,
          );
          break;
        }
        case "unstage": {
          const paths = mutation.originalPath
            ? [mutation.path, mutation.originalPath]
            : [mutation.path];
          try {
            await this.run(
              repo,
              ["--literal-pathspecs", "restore", "--staged", "--", ...paths],
              signal,
            );
          } catch (error) {
            // Unborn HEAD fails `restore --staged`; fall back to `rm --cached`
            if (
              error instanceof GitError &&
              /(?:unborn|HEAD|not a valid object name|does not have any commits)/i.test(
                error.stderr,
              )
            ) {
              await this.run(
                repo,
                ["--literal-pathspecs", "rm", "--cached", "-f", "--", ...paths],
                signal,
              );
            } else {
              throw error;
            }
          }
          break;
        }
        case "stageAll": {
          await this.run(repo, ["add", "-A"], signal);
          break;
        }
        case "unstageAll": {
          try {
            await this.run(repo, ["restore", "--staged", "--", "."], signal);
          } catch (error) {
            if (
              error instanceof GitError &&
              /(?:unborn|HEAD|not a valid object name|does not have any commits)/i.test(
                error.stderr,
              )
            ) {
              await this.run(
                repo,
                ["rm", "--cached", "-r", "-f", "--", "."],
                signal,
              );
            } else {
              throw error;
            }
          }
          break;
        }
        case "discard": {
          let kind = mutation.kind;
          if (!kind) {
            const scoped = parseStatus(
              await this.run(
                repo,
                [
                  "--literal-pathspecs",
                  "status",
                  "--porcelain=v2",
                  "-z",
                  "--untracked-files=all",
                  "--",
                  mutation.path,
                ],
                signal,
              ),
            );
            kind = scoped.files.find(({ path }) => path === mutation.path)?.kind;
          }
          if (kind === "untracked") {
            await this.run(
              repo,
              ["--literal-pathspecs", "clean", "-f", "-d", "--", mutation.path],
              signal,
            );
          } else {
            await this.run(
              repo,
              ["--literal-pathspecs", "restore", "--worktree", "--", mutation.path],
              signal,
            );
          }
          break;
        }
        case "commit":
          if (!mutation.message.trim())
            throw new Error("Enter a commit message.");
          await this.run(
            repo,
            ["commit", ...(mutation.amend ? ["--amend"] : []), "-F", "-"],
            signal,
            mutation.message,
          );
          break;
        case "branch": {
          const name = mutation.name;
          if (
            name.startsWith("-") ||
            name === "HEAD" ||
            !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(mutation.sha)
          ) {
            throw new Error(
              "Enter a valid branch name and select an existing commit.",
            );
          }
          await this.run(
            repo,
            ["check-ref-format", `refs/heads/${name}`],
            signal,
          );
          await this.run(
            repo,
            ["branch", "--", name, `${mutation.sha}^{commit}`],
            signal,
          );
          break;
        }
        case "createBranch": {
          const name = mutation.name.trim();
          if (!name || name.startsWith("-") || name === "HEAD") {
            throw new Error("Enter a valid branch name.");
          }
          await this.run(
            repo,
            ["check-ref-format", `refs/heads/${name}`],
            signal,
          );
          await this.run(repo, ["switch", "-c", name], signal);
          break;
        }
        case "checkout":
        case "deleteBranch": {
          await this.localBranch(repo, mutation.name, signal);
          await this.run(
            repo,
            mutation.action === "checkout"
              ? ["switch", "--", mutation.name]
              : ["branch", "-d", "--", mutation.name],
            signal,
          );
          break;
        }
        case "checkoutCommit": {
          if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(mutation.sha)) {
            throw new Error("Invalid commit SHA.");
          }
          await this.run(repo, ["checkout", "--detach", mutation.sha], signal);
          break;
        }
        case "tag": {
          const name = mutation.name.trim();
          if (!name || name.startsWith("-") || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(mutation.sha)) {
            throw new Error("Enter a valid tag name and select an existing commit.");
          }
          await this.run(repo, ["check-ref-format", `refs/tags/${name}`], signal);
          await this.run(repo, ["tag", "-a", name, "-m", `Tag ${name}`, mutation.sha], signal);
          break;
        }
        case "stash": {
          const args = ["stash", "push", "--include-untracked"];
          if (mutation.message?.trim()) {
            args.push("-m", mutation.message.trim());
          }
          await this.run(repo, args, signal);
          break;
        }
        case "stashPop": {
          await this.run(repo, ["stash", "pop"], signal);
          break;
        }
        case "revert": {
          if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(mutation.sha)) {
            throw new Error("Invalid commit SHA.");
          }
          const line = (
            await this.run(
              repo,
              ["rev-list", "--parents", "-n", "1", mutation.sha, "--"],
              signal,
            )
          ).trim();
          const parts = line ? line.split(/\s+/) : [];
          const args =
            parts.length > 2
              ? ["revert", "--no-edit", "-m", "1", mutation.sha]
              : ["revert", "--no-edit", mutation.sha];
          await this.run(repo, args, signal);
          break;
        }
        case "push": {
          let branch = "";
          try {
            branch = (
              await this.run(
                repo,
                ["symbolic-ref", "--quiet", "--short", "HEAD"],
                signal,
              )
            ).trim();
          } catch {
            throw new Error(
              "Cannot push from a detached HEAD. Checkout or create a branch first.",
            );
          }
          if (!branch) {
            throw new Error(
              "Cannot push from a detached HEAD. Checkout or create a branch first.",
            );
          }

          let remote = "";
          let ref = "";
          try {
            const [, remoteRaw, refRaw] = await Promise.all([
              this.run(
                repo,
                [
                  "rev-parse",
                  "--abbrev-ref",
                  "--symbolic-full-name",
                  "@{upstream}",
                ],
                signal,
              ),
              this.run(
                repo,
                ["config", "--get", `branch.${branch}.remote`],
                signal,
              ),
              this.run(
                repo,
                ["config", "--get", `branch.${branch}.merge`],
                signal,
              ),
            ]);
            remote = remoteRaw.trim();
            ref = refRaw.trim();
          } catch {
            // No upstream configured yet for this branch
          }

          if (remote && ref.startsWith("refs/heads/")) {
            await this.withAskpass((askpassEnv) =>
              this.run(
                repo,
                ["push", "--", remote, `HEAD:${ref}`],
                signal,
                undefined,
                askpassEnv,
              ),
            );
            break;
          }

          if (!mutation.setUpstream) {
            throw new Error("The current branch has no valid upstream.");
          }

          const remotes = (await this.run(repo, ["remote"], signal))
            .split(/\r?\n/)
            .map((r) => r.trim())
            .filter(Boolean);
          if (!remotes.length) {
            throw new Error(
              "No Git remote is configured for this repository.",
            );
          }
          const targetRemote = remotes.includes("origin")
            ? "origin"
            : remotes[0];
          await this.withAskpass((askpassEnv) =>
            this.run(
              repo,
              [
                "push",
                "--set-upstream",
                "--",
                targetRemote,
                `HEAD:refs/heads/${branch}`,
              ],
              signal,
              undefined,
              askpassEnv,
            ),
          );
          break;
        }
        case "pull":
          await this.withAskpass((askpassEnv) =>
            this.run(repo, ["pull", "--no-edit"], signal, undefined, askpassEnv),
          );
          break;
        case "merge": {
          if (mutation.source === mutation.target)
            throw new Error("Choose two different branches.");
          await this.localBranch(repo, mutation.source, signal);
          await this.localBranch(repo, mutation.target, signal);
          const status = await this.run(
            repo,
            ["status", "--porcelain=v2", "-z", "--untracked-files=all"],
            signal,
          );
          if (status)
            throw new Error(
              "Commit or stash all working-tree changes before switching branches and merging.",
            );
          await this.run(repo, ["switch", "--", mutation.target], signal);
          await this.run(
            repo,
            ["merge", "--no-edit", "--", `refs/heads/${mutation.source}`],
            signal,
          );
          break;
        }
        case "resolve": {
          const file = await this.conflictFile(repo, mutation.path, signal);
          if (file.revision !== mutation.revision)
            throw new Error(
              "The conflict file changed since it was opened. Reload it before resolving.",
            );
          const handle = await open(file.fullPath, "r+");
          try {
            const current = await handle.readFile();
            if (
              createHash("sha256").update(current).digest("hex") !==
              mutation.revision
            )
              throw new Error(
                "The conflict file changed since it was opened. Reload it before resolving.",
              );
            const bytes = Buffer.from(mutation.content, "utf8");
            let written = 0;
            while (written < bytes.length) {
              const result = await handle.write(
                bytes,
                written,
                bytes.length - written,
                written,
              );
              if (!result.bytesWritten)
                throw new Error("Could not write the resolved file.");
              written += result.bytesWritten;
            }
            await handle.truncate(bytes.length);
          } finally {
            await handle.close();
          }
          await this.run(
            repo,
            ["--literal-pathspecs", "add", "--", mutation.path],
            signal,
          );
          break;
        }
      }
      return true;
    });
  }

  private async withAskpass<T>(
    action: (env?: Record<string, string>) => Promise<T>,
  ): Promise<T> {
    if (!this.askCredential) return action();
    const ask = this.askCredential;
    const token = randomBytes(24).toString("hex");
    const dir = await mkdtemp(join(tmpdir(), "gfg-askpass-"));
    const scriptJs = join(dir, "askpass.cjs");
    const isWin = process.platform === "win32";
    const wrapper = join(dir, isWin ? "askpass.cmd" : "askpass.sh");

    const jsBody = `"use strict";
const http = require("node:http");
const prompt = process.argv[2] || "";
const port = Number(process.env.GFG_ASKPASS_PORT);
const token = process.env.GFG_ASKPASS_TOKEN || "";
const payload = JSON.stringify({ prompt });
const req = http.request(
  {
    host: "127.0.0.1",
    port,
    method: "POST",
    headers: {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(payload),
      "x-askpass-token": token,
    },
  },
  (res) => {
    let body = "";
    res.setEncoding("utf8");
    res.on("data", (chunk) => { body += chunk; });
    res.on("end", () => {
      if (res.statusCode === 200) {
        process.stdout.write(body + "\\n");
        process.exit(0);
      } else {
        process.exit(1);
      }
    });
  },
);
req.on("error", () => process.exit(1));
req.end(payload);
`;
    await writeFile(scriptJs, jsBody, { mode: 0o600 });
    if (isWin) {
      await writeFile(
        wrapper,
        `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"%GFG_NODE_BIN%" "%GFG_ASKPASS_JS%" %*\r\n`,
        { mode: 0o700 },
      );
    } else {
      await writeFile(
        wrapper,
        `#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec "$GFG_NODE_BIN" "$GFG_ASKPASS_JS" "$@"\n`,
        { mode: 0o700 },
      );
    }

    const server = createServer((req, res) => {
      if (req.method !== "POST" || req.headers["x-askpass-token"] !== token) {
        res.statusCode = 403;
        res.end();
        return;
      }
      let raw = "";
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        raw += chunk;
      });
      req.on("end", () => {
        let prompt = "";
        try {
          prompt = String((JSON.parse(raw) as { prompt?: unknown }).prompt ?? "");
        } catch {
          res.statusCode = 400;
          res.end();
          return;
        }
        void ask(prompt).then(
          (answer) => {
            if (answer === undefined) {
              res.statusCode = 204;
              res.end();
            } else {
              res.statusCode = 200;
              res.end(answer);
            }
          },
          () => {
            res.statusCode = 500;
            res.end();
          },
        );
      });
    });

    try {
      const port = await new Promise<number>((resolvePort, rejectPort) => {
        server.once("error", rejectPort);
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          if (address && typeof address !== "string") resolvePort(address.port);
          else rejectPort(new Error("Could not start credential helper server."));
        });
      });
      return await action({
        GIT_ASKPASS: wrapper,
        SSH_ASKPASS: wrapper,
        SSH_ASKPASS_REQUIRE: "force",
        GFG_NODE_BIN: process.execPath,
        GFG_ASKPASS_JS: scriptJs,
        GFG_ASKPASS_PORT: String(port),
        GFG_ASKPASS_TOKEN: token,
      });
    } finally {
      server.close();
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  private async localBranch(
    repo: string,
    name: string,
    signal: AbortSignal,
  ): Promise<void> {
    if (!name || name.startsWith("-") || name === "HEAD")
      throw new Error("Invalid local branch name.");
    await this.run(repo, ["check-ref-format", `refs/heads/${name}`], signal);
    await this.run(
      repo,
      ["show-ref", "--verify", "--quiet", `refs/heads/${name}`],
      signal,
    );
  }

  watchPaths(repo: string, signal: AbortSignal): Promise<string[]> {
    return this.queued(repo, signal, async () => {
      const output = await this.run(
        repo,
        [
          "rev-parse",
          "--path-format=absolute",
          "--git-path",
          "HEAD",
          "--git-path",
          "index",
          "--git-path",
          "refs",
          "--git-path",
          "packed-refs",
        ],
        signal,
      );
      return output.split(/\r?\n/).filter(Boolean);
    });
  }
}
