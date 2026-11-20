import type {
  Branch,
  Commit,
  Status,
  WorkingFile,
} from "../shared/messages.js";

export function parseLog(output: string): Commit[] {
  const parts = output.split("\0");
  if (parts.pop() !== "" || parts.length % 5 !== 0) {
    throw new Error("Unexpected Git log format.");
  }
  const commits: Commit[] = [];
  for (let i = 0; i < parts.length; i += 5) {
    const [sha, parents, author, date, subject] = parts.slice(i, i + 5);
    commits.push({
      sha,
      parents: parents ? parents.split(" ") : [],
      author,
      date,
      subject,
    });
  }
  return commits;
}

export function parseBranches(output: string): Branch[] {
  return output
    .split(/\r?\n/)
    .filter(Boolean)
    .map((record) => {
      const [ref, sha, upstream, tracking, symref] = record.split("\0");
      if (symref) return null;
      const remote = ref.startsWith("refs/remotes/");
      return {
        name: ref.slice(remote ? "refs/remotes/".length : "refs/heads/".length),
        ref,
        sha,
        upstream,
        ahead: Number(/ahead (\d+)/.exec(tracking)?.[1] ?? 0),
        behind: Number(/behind (\d+)/.exec(tracking)?.[1] ?? 0),
        remote,
      };
    })
    .filter((branch): branch is Branch => branch !== null);
}

export function parseStatus(output: string): Status {
  const status: Status = {
    head: null,
    branch: null,
    ahead: 0,
    behind: 0,
    files: [],
  };
  const records = output.split("\0");
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (record.startsWith("# branch.oid ")) {
      const oid = record.slice(13);
      status.head = oid === "(initial)" ? null : oid;
    } else if (record.startsWith("# branch.head ")) {
      const branch = record.slice(14);
      status.branch = branch === "(detached)" ? null : branch;
    } else if (record.startsWith("# branch.ab ")) {
      const [, ahead, behind] =
        /^# branch\.ab \+(\d+) -(\d+)$/.exec(record) ?? [];
      status.ahead = Number(ahead);
      status.behind = Number(behind);
    } else if (record.startsWith("? ")) {
      status.files.push({
        path: record.slice(2),
        index: ".",
        worktree: "?",
        kind: "untracked",
      });
    } else if (/^[12u] /.test(record)) {
      const type = record[0];
      const count = type === "1" ? 8 : type === "2" ? 9 : 10;
      const prefix = record.split(" ", count);
      const [index, worktree] = prefix[1];
      const file: WorkingFile = {
        path: record.slice(prefix.join(" ").length + 1),
        index,
        worktree,
        kind: type === "u" ? "conflict" : "tracked",
      };
      if (type === "2") file.originalPath = records[++i];
      status.files.push(file);
    }
  }
  return status;
}
