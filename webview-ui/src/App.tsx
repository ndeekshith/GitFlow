import { useEffect, useState } from "react";
import { CommitGraph } from "./components/CommitGraph";
import { useStore } from "./store";

export function App() {
  const {
    repos,
    repo,
    data,
    busy,
    paging,
    writing,
    error,
    refresh,
    selectRepo,
    more,
    dismiss,
    mutate,
  } = useStore();
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const [branch, setBranch] = useState("");
  const [selected, setSelected] = useState("");
  const commit = data?.commits.find(({ sha }) => sha === selected);
  const disabled = busy || writing;
  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <>
      <header>
        <strong>GitFlow Graph</strong>
        <select
          aria-label="Repository"
          value={repo}
          disabled={!repos.length || writing}
          onChange={(event) => {
            setSelected("");
            setBranch("");
            setMessage("");
            setAmend(false);
            void selectRepo(event.target.value);
          }}
        >
          {!repos.length && <option value="">No repositories</option>}
          {repos.map(({ id, name }) => (
            <option key={id} value={id} title={id}>
              {name}
            </option>
          ))}
        </select>
        <button disabled={writing} onClick={refresh}>
          Refresh
        </button>
        {(busy || writing) && (
          <span role="status">
            {writing ? "Git operation in progress…" : "Reading Git…"}
          </span>
        )}
      </header>
      {error && (
        <div className="toast" role="alert">
          {error} <button onClick={dismiss}>Dismiss</button>
        </div>
      )}
      {!data && !busy && !error && (
        <p className="empty">
          Open a folder in a Git working tree to get started.
        </p>
      )}
      {data && (
        <main>
          <aside aria-label="Branches">
            <h2>Branches</h2>
            <p>{data.status.branch ?? "Detached HEAD"}</p>
            {[false, true].map((remote) => (
              <section key={String(remote)}>
                <h3>{remote ? "Remote" : "Local"}</h3>
                <ul>
                  {data.branches
                    .filter((branch) => branch.remote === remote)
                    .map((branch) => (
                      <li
                        key={branch.ref}
                        title={branch.upstream || branch.ref}
                      >
                        {branch.name}{" "}
                        {branch.ahead || branch.behind
                          ? `↑${branch.ahead} ↓${branch.behind}`
                          : ""}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </aside>
          <article aria-label="Commit history" className="history">
            <h2>History</h2>
            {!data.commits.length && <p>No commits yet.</p>}
            <CommitGraph
              key={repo}
              data={data}
              selected={selected}
              select={setSelected}
              wip={data.status.files.length > 0}
            />
            {data.nextOffset !== null && (
              <button disabled={busy || paging} onClick={more}>
                {paging ? "Loading…" : "Load more"}
              </button>
            )}
          </article>
          <aside aria-label="Working tree">
            {commit && (
              <section>
                <h2>Selected commit</h2>
                <p>{commit.subject}</p>
                <p>
                  <code>{commit.sha}</code>
                </p>
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await mutate({
                        action: "branch",
                        name: branch.trim(),
                        sha: commit.sha,
                      })
                    )
                      setBranch("");
                  }}
                >
                  <input
                    aria-label="New branch name"
                    value={branch}
                    onChange={(event) => setBranch(event.target.value)}
                  />
                  <button disabled={disabled || !branch.trim()}>
                    Create branch here
                  </button>
                </form>
              </section>
            )}
            <h2>Working tree</h2>
            {!data.status.files.length && <p>Working tree is clean.</p>}
            {(["unstaged", "staged"] as const).map((group) => {
              const staged = group === "staged";
              return (
                <section key={group}>
                  <h3>{staged ? "Staged" : "Unstaged"}</h3>
                  <ul>
                    {data.status.files
                      .filter((file) =>
                        staged
                          ? file.index !== "." && file.kind !== "conflict"
                          : file.worktree !== "." || file.kind === "conflict",
                      )
                      .map((file) => (
                        <li key={file.path}>
                          <code>
                            {file.index}
                            {file.worktree}
                          </code>{" "}
                          {file.path}{" "}
                          <button
                            disabled={disabled}
                            onClick={() =>
                              mutate({
                                action: staged ? "unstage" : "stage",
                                path: file.path,
                              })
                            }
                          >
                            {staged ? "Unstage" : "Stage"}
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              );
            })}
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (await mutate({ action: "commit", message, amend })) {
                  setMessage("");
                  setAmend(false);
                }
              }}
            >
              <textarea
                aria-label="Commit message"
                placeholder="Commit message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <label>
                <input
                  type="checkbox"
                  checked={amend}
                  disabled={!data.status.head}
                  onChange={(event) => setAmend(event.target.checked)}
                />{" "}
                Amend
              </label>
              <button
                disabled={
                  disabled || !message.trim() || (amend && !data.status.head)
                }
              >
                {amend ? "Amend commit" : "Commit"}
              </button>
            </form>
          </aside>
        </main>
      )}
    </>
  );
}
