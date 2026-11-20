import { spawn } from "node:child_process";
import type { Mutation, Page, Snapshot } from "../shared/messages.js";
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

export class GitService {
  private readonly queue = new Map<string, Promise<void>>();

  constructor(private readonly executable: () => string) {}

  private run(
    cwd: string,
    args: string[],
    signal: AbortSignal,
    input?: string,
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
        else if (code !== 0) reject(new GitError(stderr, code));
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
          "--all",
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

  snapshot(repo: string, size: number, signal: AbortSignal): Promise<Snapshot> {
    return this.queued(repo, signal, async () => {
      const status = parseStatus(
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
      const branches = parseBranches(
        await this.run(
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
      );
      const history = await this.page(repo, 0, size, signal);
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
        case "stage":
        case "unstage": {
          const status = parseStatus(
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
          const file = status.files.find(({ path }) => path === mutation.path);
          if (!file)
            throw new Error("This file is no longer listed in Git status.");
          const paths = [file.path];
          if (file.originalPath) paths.push(file.originalPath);
          if (mutation.action === "stage") {
            await this.run(
              repo,
              ["--literal-pathspecs", "add", "-A", "--", ...paths],
              signal,
            );
          } else if (status.head) {
            await this.run(
              repo,
              ["--literal-pathspecs", "restore", "--staged", "--", ...paths],
              signal,
            );
          } else {
            await this.run(
              repo,
              ["--literal-pathspecs", "rm", "--cached", "-f", "--", ...paths],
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
      }
      return true;
    });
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
