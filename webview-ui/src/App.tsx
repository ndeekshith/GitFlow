import { useEffect, useState } from "react";
import { CommitGraph } from "./components/CommitGraph";
import { CommitDetails } from "./components/CommitDetails";
import { ConflictEditor } from "./components/ConflictEditor";
import { useStore } from "./store";

function Icon({ name }: { name: IconName }) {
  const path = {
    refresh: "M4 4v5h5M20 20v-5h-5M20 9a8 8 0 0 0-14-3M4 15a8 8 0 0 0 14 3",
    terminal: "M4 6h16v12H4zM8 10l2 2-2 2M12 14h4",
    pull: "M12 4v12M8 12l4 4 4-4M5 20h14",
    push: "M12 20V8M8 12l4-4 4 4M5 4h14",
    branch:
      "M7 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm10-8a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 8h6M7 10v4",
    remote:
      "M4 14a8 8 0 0 1 16 0M7 14a5 5 0 0 1 10 0M10 14a2 2 0 0 1 4 0M12 18h.01",
    merge:
      "M7 5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm10 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM7 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm2-12c4 0 4 8 8 8M9 17c4 0 4-8 8-8",
    history: "M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4M12 8v4l3 2",
    details: "M6 4h12v16H6zM9 8h6M9 12h6M9 16h4",
    checkout: "M13 5l7 7-7 7M20 12H4",
    delete: "M6 7h12M9 7V5h6v2m-8 3v8m4-8v8m4-8v8M7 7l1 13h8l1-13",
    resolve: "M5 12l4 4L19 6",
    stage: "M5 12h14M12 5l7 7-7 7",
    commit: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-4v4m0 10v4m9-9h-4M7 12H3",
  }[name];
  return (
    <svg
      className="gfIcon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

type IconName =
  | "refresh"
  | "terminal"
  | "pull"
  | "push"
  | "branch"
  | "remote"
  | "merge"
  | "history"
  | "details"
  | "checkout"
  | "delete"
  | "resolve"
  | "stage"
  | "commit";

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
    terminal,
  } = useStore();
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const [branch, setBranch] = useState("");
  const [selected, setSelected] = useState("");
  const [conflict, setConflict] = useState("");
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");
  const [showAuthor, setShowAuthor] = useState(true);
  const [showDate, setShowDate] = useState(true);
  const [showSha, setShowSha] = useState(true);
  const [authorFilter, setAuthorFilter] = useState("");
  const [scale, setScale] = useState(100);
  const [zoom, setZoom] = useState(100);
  const [branchQuery, setBranchQuery] = useState("");
  const [fileQuery, setFileQuery] = useState("");
  const commit = data?.commits.find(({ sha }) => sha === selected);
  const localBranches = data?.branches.filter((item) => !item.remote) ?? [];
  const currentBranch = data?.status.branch ?? "";
  const authors = [
    ...new Set(
      (data?.commits ?? []).map(({ author }) => author).filter(Boolean),
    ),
  ];
  const visibleCommits = authorFilter
    ? (data?.commits ?? []).filter(({ author }) => author === authorFilter)
    : (data?.commits ?? []);
  const disabled = busy || writing;
  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <>
      <header className="appHeader">
        <div className="appIdentity">
          <strong>GitFlow Graph</strong>
          <span className="meta">
            {data?.status.branch ? `on ${data.status.branch}` : "No repository"}
          </span>
        </div>
        <div className="toolbar">
          <select
            aria-label="Branch"
            value={
              localBranches.some((item) => item.name === currentBranch)
                ? currentBranch
                : ""
            }
            disabled={!data || disabled}
            onChange={(event) => {
              const name = event.target.value;
              if (!name || name === data?.status.branch) return;
              void mutate({ action: "checkout", name });
            }}
          >
            <option value="">
              {currentBranch ? `Branch: ${currentBranch}` : "Select branch"}
            </option>
            {localBranches.map((item) => (
              <option key={item.ref} value={item.name} title={item.ref}>
                {item.name}
              </option>
            ))}
          </select>
          <button disabled={writing} onClick={refresh}>
            <Icon name="refresh" /> Refresh
          </button>
          <button disabled={!repo} onClick={() => void terminal()}>
            <Icon name="terminal" /> Terminal
          </button>
          <button
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "pull" })}
          >
            <Icon name="pull" /> Pull
          </button>
          <button
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "push" })}
          >
            <Icon name="push" /> Push
          </button>
        </div>
        {(busy || writing) && (
          <span role="status" className="meta">
            {writing ? "Git operation in progress…" : "Reading Git…"}
          </span>
        )}
      </header>
      {!!repos.length && (
        <nav className="repoTabs" aria-label="Repository tabs">
          {repos.map((item) => (
            <button
              key={item.id}
              className={`repoTab${repo === item.id ? " active" : ""}`}
              onClick={() => {
                if (item.id === repo) return;
                setSelected("");
                setConflict("");
                void selectRepo(item.id);
              }}
            >
              {item.name}
            </button>
          ))}
        </nav>
      )}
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
        <main className="workspace">
          <aside aria-label="Branches" className="panel branchPanel">
            <h2>Branches</h2>
            <label>
              Repository
              <select
                aria-label="Repository"
                value={repo}
                disabled={!repos.length || writing}
                onChange={(event) => {
                  setSelected("");
                  setBranch("");
                  setMessage("");
                  setAmend(false);
                  setConflict("");
                  setMergeSource("");
                  setMergeTarget("");
                  setBranchQuery("");
                  setFileQuery("");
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
            </label>
            <p className="meta">{data.status.branch ?? "Detached HEAD"}</p>
            <input
              aria-label="Filter branches"
              placeholder="Filter branches…"
              value={branchQuery}
              onChange={(event) => setBranchQuery(event.target.value)}
            />
            {[false, true].map((remote) => (
              <section key={String(remote)}>
                <h3>{remote ? "Remote" : "Local"}</h3>
                <ul className="branchList">
                  {data.branches
                    .filter(
                      (branch) =>
                        branch.remote === remote &&
                        (!branchQuery ||
                          branch.name
                            .toLowerCase()
                            .includes(branchQuery.toLowerCase())),
                    )
                    .map((branch) => (
                      <li
                        className="branchItem"
                        key={branch.ref}
                        title={branch.upstream || branch.ref}
                        draggable={!remote && !disabled}
                        onDragStart={(event) => {
                          if (!remote)
                            event.dataTransfer.setData(
                              "application/x-gitflow-branch",
                              branch.name,
                            );
                        }}
                        onDragOver={(event) => {
                          if (
                            !remote &&
                            !disabled &&
                            event.dataTransfer.types.includes(
                              "application/x-gitflow-branch",
                            )
                          )
                            event.preventDefault();
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          const source = event.dataTransfer.getData(
                            "application/x-gitflow-branch",
                          );
                          if (
                            !remote &&
                            !disabled &&
                            source &&
                            source !== branch.name
                          )
                            void mutate({
                              action: "merge",
                              source,
                              target: branch.name,
                            });
                        }}
                      >
                        <div className="branchLine">
                          <span>{branch.name}</span>
                          <span className="meta">
                            {branch.ahead || branch.behind
                              ? `↑${branch.ahead} ↓${branch.behind}`
                              : ""}
                          </span>
                        </div>
                        {!remote && (
                          <div className="actions">
                            <button
                              disabled={
                                disabled || data.status.branch === branch.name
                              }
                              onClick={() =>
                                void mutate({
                                  action: "checkout",
                                  name: branch.name,
                                })
                              }
                            >
                              <Icon name="checkout" /> Checkout
                            </button>{" "}
                            <button
                              disabled={
                                disabled || data.status.branch === branch.name
                              }
                              onClick={() =>
                                void mutate({
                                  action: "deleteBranch",
                                  name: branch.name,
                                })
                              }
                            >
                              <Icon name="delete" /> Delete
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
            <section className="mergeSection">
              <h3>Merge</h3>
              <p className="meta">
                Drag a local branch onto another branch, or choose here.
              </p>
              <label>
                Source
                <select
                  value={mergeSource}
                  onChange={(event) => setMergeSource(event.target.value)}
                >
                  <option value="">Select branch</option>
                  {data.branches
                    .filter((item) => !item.remote)
                    .map((item) => (
                      <option key={item.ref} value={item.name}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Target
                <select
                  value={mergeTarget}
                  onChange={(event) => setMergeTarget(event.target.value)}
                >
                  <option value="">Select branch</option>
                  {data.branches
                    .filter((item) => !item.remote)
                    .map((item) => (
                      <option key={item.ref} value={item.name}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
              <button
                disabled={
                  disabled ||
                  !mergeSource ||
                  !mergeTarget ||
                  mergeSource === mergeTarget
                }
                onClick={() =>
                  void mutate({
                    action: "merge",
                    source: mergeSource,
                    target: mergeTarget,
                  })
                }
              >
                <Icon name="merge" /> Merge branches
              </button>
            </section>
          </aside>
          <article aria-label="Commit history" className="panel history">
            <h2>History</h2>
            <div className="historyControls">
              <label>
                Author
                <select
                  value={authorFilter}
                  onChange={(event) => setAuthorFilter(event.target.value)}
                >
                  <option value="">All</option>
                  {authors.map((author) => (
                    <option key={author} value={author}>
                      {author}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Graph size
                <input
                  type="range"
                  min={80}
                  max={130}
                  value={scale}
                  onChange={(event) => setScale(Number(event.target.value))}
                />
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showAuthor}
                  onChange={(event) => setShowAuthor(event.target.checked)}
                />
                Author
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showDate}
                  onChange={(event) => setShowDate(event.target.checked)}
                />
                Date
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showSha}
                  onChange={(event) => setShowSha(event.target.checked)}
                />
                SHA
              </label>
            </div>
            {!visibleCommits.length && <p>No commits yet.</p>}
            <CommitGraph
              key={repo}
              data={data}
              commits={visibleCommits}
              selected={selected}
              select={setSelected}
              wip={data.status.files.length > 0}
              showAuthor={showAuthor}
              showDate={showDate}
              showSha={showSha}
              scale={scale}
            />
            {data.nextOffset !== null && (
              <button disabled={busy || paging} onClick={more}>
                {paging ? "Loading…" : "Load more"}
              </button>
            )}
            {commit && (
              <section className="selectedCommitBox">
                <h3>Selected commit details</h3>
                <p className="subject">{commit.subject}</p>
                <p>
                  <code>{commit.sha}</code>
                </p>
                <CommitDetails repo={repo} sha={commit.sha} />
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
                    <Icon name="branch" /> Create branch here
                  </button>
                </form>
              </section>
            )}
          </article>
          <aside aria-label="Working tree" className="panel detailsPanel">
            <h2>Working tree</h2>
            <input
              aria-label="Filter working tree files"
              placeholder="Filter files…"
              value={fileQuery}
              onChange={(event) => setFileQuery(event.target.value)}
            />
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
                      .filter(
                        (file) =>
                          !fileQuery ||
                          file.path
                            .toLowerCase()
                            .includes(fileQuery.toLowerCase()),
                      )
                      .map((file) => (
                        <li key={file.path}>
                          <code>
                            {file.index}
                            {file.worktree}
                          </code>{" "}
                          {file.path}{" "}
                          {file.kind === "conflict" && (
                            <button
                              disabled={disabled}
                              onClick={() => setConflict(file.path)}
                            >
                              <Icon name="resolve" /> Resolve
                            </button>
                          )}{" "}
                          <button
                            disabled={disabled}
                            onClick={() =>
                              mutate({
                                action: staged ? "unstage" : "stage",
                                path: file.path,
                              })
                            }
                          >
                            <Icon name="stage" /> {staged ? "Unstage" : "Stage"}
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              );
            })}
            {conflict && (
              <ConflictEditor
                key={`${repo}:${conflict}`}
                repo={repo}
                path={conflict}
                mutate={mutate}
                close={() => setConflict("")}
              />
            )}
            <form
              className="commitForm"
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
                <Icon name="commit" /> {amend ? "Amend commit" : "Commit"}
              </button>
            </form>
          </aside>
        </main>
      )}
      <footer className="statusBar" style={{ fontSize: `${zoom}%` }}>
        <span>Commits: {visibleCommits.length}</span>
        <span>Branches: {localBranches.length}</span>
        <span>Changes: {data?.status.files.length ?? 0}</span>
        <span className="spacer" />
        <button
          onClick={() => setZoom((value) => Math.max(80, value - 10))}
          aria-label="Zoom out"
        >
          –
        </button>
        <button onClick={() => setZoom(100)} aria-label="Reset zoom">
          {zoom}%
        </button>
        <button
          onClick={() => setZoom((value) => Math.min(130, value + 10))}
          aria-label="Zoom in"
        >
          +
        </button>
      </footer>
    </>
  );
}
