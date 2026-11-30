import { useEffect, useState } from "react";
import { CommitGraph } from "./components/CommitGraph";
import { ConflictEditor } from "./components/ConflictEditor";
import { FileIcon } from "./components/FileIcon";
import { useStore } from "./store";

function Icon({ name }: { name: IconName }) {
  const path = {
    git: "M15 6a3 3 0 1 0-2.83 2H9.83a3 3 0 1 0 0 2h2.34a3.001 3.001 0 0 0 2.83 2 3 3 0 1 0 0-6zM6 10a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm12-3a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm0 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2z",
    refresh: "M4 4v5h5M20 20v-5h-5M20 9a8 8 0 0 0-14-3M4 15a8 8 0 0 0 14 3",
    terminal: "M4 6h16v12H4zM8 10l2 2-2 2M12 14h4",
    pull: "M12 4v12M8 12l4 4 4-4M5 20h14",
    push: "M12 20V8M8 12l4-4 4 4M5 4h14",
    stash: "M4 6h16M4 12h16M4 18h16",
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
    repo: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zm0 0A2.5 2.5 0 0 0 6.5 22H20v-3",
    search: "M21 21l-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z",
    chevronDown: "M6 9l6 6 6-6",
    chevronRight: "M9 18l6-6-6-6",
    plus: "M12 5v14M5 12h14",
  }[name];
  return (
    <svg
      style={{
        width: 14,
        height: 14,
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
      }}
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
  | "git"
  | "refresh"
  | "terminal"
  | "pull"
  | "push"
  | "stash"
  | "branch"
  | "remote"
  | "merge"
  | "history"
  | "details"
  | "checkout"
  | "delete"
  | "resolve"
  | "stage"
  | "commit"
  | "repo"
  | "search"
  | "chevronDown"
  | "chevronRight"
  | "plus";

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

  const [localExpanded, setLocalExpanded] = useState(true);
  const [remoteExpanded, setRemoteExpanded] = useState(true);
  const [mergeExpanded, setMergeExpanded] = useState(false);

  const localBranches = data?.branches.filter((item) => !item.remote) ?? [];
  const remoteBranches = data?.branches.filter((item) => item.remote) ?? [];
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
      {/* 1. Apple macOS Frosted Header */}
      <header className="apple-top-bar">
        <div className="apple-window-group">
          {/* macOS 3 traffic lights */}
          <div className="apple-traffic-lights">
            <div className="apple-light close" />
            <div className="apple-light minimize" />
            <div className="apple-light maximize" />
          </div>

          <div className="apple-brand-title">
            <Icon name="git" />
            <span>GitFlow</span>
            <span className="apple-brand-badge">Pro Graph</span>
          </div>

          {/* Apple Segmented Repo Picker */}
          <div className="apple-repo-picker" title="Switch Workspace Repository">
            <Icon name="repo" />
            <select
              aria-label="Repository"
              value={repo}
              disabled={!repos.length || writing}
              onChange={(event) => {
                setSelected("");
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
              {!repos.length && <option value="">No Repositories</option>}
              {repos.map(({ id, name }) => (
                <option key={id} value={id} title={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Central Apple Segmented Control Toolbar */}
        <div className="apple-segmented-toolbar">
          <button
            className="apple-segmented-btn"
            disabled={writing}
            onClick={refresh}
            title="Refresh repository"
          >
            <Icon name="refresh" />
            <span>Sync</span>
          </button>

          <button
            className="apple-segmented-btn"
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "pull" })}
            title="Pull changes from remote"
          >
            <Icon name="pull" />
            <span>Pull</span>
          </button>

          <button
            className="apple-segmented-btn"
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "push" })}
            title="Push commits to remote"
          >
            <Icon name="push" />
            <span>Push</span>
          </button>

          <button
            className="apple-segmented-btn"
            disabled={!data || disabled || !data.status.files.length}
            onClick={() => void mutate({ action: "stash" })}
            title="Stash working tree changes"
          >
            <Icon name="stash" />
            <span>Stash</span>
          </button>

          <button
            className="apple-segmented-btn"
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "stashPop" })}
            title="Pop latest stash"
          >
            <Icon name="stash" />
            <span>Pop Stash</span>
          </button>

          <button
            className={`apple-segmented-btn${data?.status.files.length ? " highlight" : ""}`}
            disabled={!data}
            onClick={() => setSelected("")}
            title="Working directory uncommitted changes"
          >
            <Icon name="commit" />
            <span>Changes ({data?.status.files.length ?? 0})</span>
          </button>

          <button
            className="apple-segmented-btn"
            disabled={!repo}
            onClick={() => void terminal()}
            title="Open Integrated Terminal"
          >
            <Icon name="terminal" />
            <span>Terminal</span>
          </button>
        </div>

        {/* Right Active Branch Capsule */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {(busy || writing) && (
            <span style={{ fontSize: 11, color: "var(--apple-teal)" }}>
              {writing ? "Updating git…" : "Syncing…"}
            </span>
          )}

          {data?.status.branch && (
            <div className="apple-branch-capsule" title="Current Active Branch">
              <Icon name="branch" />
              <select
                aria-label="Active Branch"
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
                <option value="">{currentBranch}</option>
                {localBranches.map((item) => (
                  <option key={item.ref} value={item.name} title={item.ref}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      {/* Error Banner */}
      {error && (
        <div style={{
          padding: "8px 16px",
          background: "var(--apple-red-soft)",
          borderBottom: "1px solid rgba(255, 69, 58, 0.3)",
          color: "var(--apple-red)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 12,
        }}>
          <span>{error}</span>
          <button className="apple-btn" onClick={dismiss} style={{ padding: "2px 8px", fontSize: 11 }}>
            Dismiss
          </button>
        </div>
      )}

      {!data && !busy && !error && (
        <div style={{ padding: "60px", textAlign: "center", color: "var(--apple-text-secondary)" }}>
          <h3>Open a Git Repository</h3>
          <p>Open a folder containing a Git working tree to visualize branches and history.</p>
        </div>
      )}

      {data && (
        <main className="apple-workspace-layout">
          {/* =========================================================
              LEFT SIDEBAR: Apple Frosted Tree Navigation
              ========================================================= */}
          <aside className="apple-sidebar-left" aria-label="Branches & Remotes">
            <div className="apple-sidebar-search">
              <div className="apple-search-field">
                <Icon name="search" />
                <input
                  aria-label="Filter branches"
                  placeholder="Search branches…"
                  value={branchQuery}
                  onChange={(e) => setBranchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Accordion 1: Local Branches */}
            <div>
              <div
                className="apple-section-header"
                onClick={() => setLocalExpanded(!localExpanded)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Icon name={localExpanded ? "chevronDown" : "chevronRight"} />
                  <span>Branches</span>
                </div>
                <span className="apple-badge">{localBranches.length}</span>
              </div>

              {localExpanded && (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 260, overflowY: "auto" }}>
                  {localBranches
                    .filter((b) => !branchQuery || b.name.toLowerCase().includes(branchQuery.toLowerCase()))
                    .map((branch) => {
                      const isCurrent = data.status.branch === branch.name;
                      return (
                        <li
                          key={branch.ref}
                          className={`apple-sidebar-item${isCurrent ? " current" : ""}`}
                          draggable={!disabled}
                          onDragStart={(e) => e.dataTransfer.setData("application/x-gitflow-branch", branch.name)}
                          onDragOver={(e) => {
                            if (!disabled && e.dataTransfer.types.includes("application/x-gitflow-branch")) {
                              e.preventDefault();
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const source = e.dataTransfer.getData("application/x-gitflow-branch");
                            if (!disabled && source && source !== branch.name) {
                              void mutate({ action: "merge", source, target: branch.name });
                            }
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, overflow: "hidden" }}>
                            <Icon name="branch" />
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {branch.name}
                            </span>
                          </div>

                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            {!isCurrent && (
                              <button
                                className="apple-btn"
                                style={{ padding: "2px 6px", fontSize: 10 }}
                                disabled={disabled}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void mutate({ action: "checkout", name: branch.name });
                                }}
                                title="Checkout branch"
                              >
                                Checkout
                              </button>
                            )}
                            {!isCurrent && (
                              <button
                                className="apple-btn danger"
                                style={{ padding: "2px 6px", fontSize: 10 }}
                                disabled={disabled}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void mutate({ action: "deleteBranch", name: branch.name });
                                }}
                                title="Delete branch"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>

            {/* Accordion 2: Remotes */}
            <div>
              <div
                className="apple-section-header"
                onClick={() => setRemoteExpanded(!remoteExpanded)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Icon name={remoteExpanded ? "chevronDown" : "chevronRight"} />
                  <span>Remotes</span>
                </div>
                <span className="apple-badge">{remoteBranches.length}</span>
              </div>

              {remoteExpanded && (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 180, overflowY: "auto" }}>
                  {remoteBranches
                    .filter((b) => !branchQuery || b.name.toLowerCase().includes(branchQuery.toLowerCase()))
                    .map((branch) => (
                      <li key={branch.ref} className="apple-sidebar-item" title={branch.ref}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <Icon name="remote" />
                          <span>{branch.name}</span>
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </div>

            {/* Accordion 3: Merge Helper Tool */}
            <div>
              <div
                className="apple-section-header"
                onClick={() => setMergeExpanded(!mergeExpanded)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Icon name={mergeExpanded ? "chevronDown" : "chevronRight"} />
                  <span>Merge Tool</span>
                </div>
              </div>

              {mergeExpanded && (
                <div style={{ padding: "8px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
                  <select
                    className="apple-search-field"
                    style={{ padding: "4px 8px", fontSize: 11, color: "#fff" }}
                    value={mergeSource}
                    onChange={(e) => setMergeSource(e.target.value)}
                  >
                    <option value="">Source Branch</option>
                    {localBranches.map((item) => (
                      <option key={item.ref} value={item.name}>{item.name}</option>
                    ))}
                  </select>

                  <select
                    className="apple-search-field"
                    style={{ padding: "4px 8px", fontSize: 11, color: "#fff" }}
                    value={mergeTarget}
                    onChange={(e) => setMergeTarget(e.target.value)}
                  >
                    <option value="">Target Branch</option>
                    {localBranches.map((item) => (
                      <option key={item.ref} value={item.name}>{item.name}</option>
                    ))}
                  </select>

                  <button
                    className="apple-btn primary"
                    style={{ marginTop: 4 }}
                    disabled={disabled || !mergeSource || !mergeTarget || mergeSource === mergeTarget}
                    onClick={() => void mutate({ action: "merge", source: mergeSource, target: mergeTarget })}
                  >
                    Merge Branches
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* =========================================================
              CENTER AREA: Apple Smooth Graph + INLINE Commit Details
              ========================================================= */}
          <section className="apple-center-graph" aria-label="Interactive Graph History">
            {/* Filter Subbar */}
            <div className="apple-graph-subbar">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, color: "var(--apple-text-tertiary)", fontWeight: 600 }}>AUTHOR:</span>
                <select
                  style={{
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid var(--apple-border)",
                    borderRadius: 6,
                    padding: "3px 8px",
                    color: "#fff",
                    fontSize: 11,
                    outline: "none",
                  }}
                  value={authorFilter}
                  onChange={(e) => setAuthorFilter(e.target.value)}
                >
                  <option value="">All Authors ({authors.length})</option>
                  {authors.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>

                <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 8 }}>
                  <span style={{ fontSize: 11, color: "var(--apple-text-tertiary)" }}>Scale:</span>
                  <input
                    type="range"
                    min={80}
                    max={130}
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    style={{ width: 65, cursor: "pointer", accentColor: "var(--apple-blue)" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--apple-text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showAuthor}
                    onChange={(e) => setShowAuthor(e.target.checked)}
                    style={{ accentColor: "var(--apple-blue)" }}
                  />
                  Author
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--apple-text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showDate}
                    onChange={(e) => setShowDate(e.target.checked)}
                    style={{ accentColor: "var(--apple-blue)" }}
                  />
                  Date
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--apple-text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showSha}
                    onChange={(e) => setShowSha(e.target.checked)}
                    style={{ accentColor: "var(--apple-blue)" }}
                  />
                  SHA
                </label>
              </div>
            </div>

            {/* Commit Graph with Inline Detail Card Rendered Inside */}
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
              repo={repo}
              mutate={mutate}
            />

            {data.nextOffset !== null && (
              <div style={{ padding: "8px 16px", borderTop: "1px solid var(--apple-border)", textAlign: "center" }}>
                <button
                  className="apple-btn"
                  disabled={busy || paging}
                  onClick={more}
                  style={{ fontSize: 11, padding: "4px 16px" }}
                >
                  {paging ? "Loading…" : "Load More Commits"}
                </button>
              </div>
            )}
          </section>

          {/* =========================================================
              RIGHT SIDEBAR: Staging & Working Changes Inspector
              ========================================================= */}
          <aside className="apple-sidebar-right" aria-label="Working Directory Changes">
            <div className="apple-inspector-header">
              <span style={{ fontSize: 12, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Working Tree ({data.status.files.length})
              </span>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Working Tree Clean or Dirty Status */}
              <div className="apple-card" style={{ borderLeft: "3px solid var(--apple-yellow)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--apple-yellow)" }}>
                    Uncommitted Changes
                  </span>
                  <span className="apple-badge">{data.status.files.length}</span>
                </div>
                <div style={{ fontSize: 11, color: "var(--apple-text-secondary)" }}>
                  {data.status.files.length === 0
                    ? "Working directory is clean. No uncommitted modifications."
                    : `${data.status.files.length} file(s) modified or untracked.`}
                </div>
              </div>

              {/* Staged & Unstaged Groups */}
              {(["staged", "unstaged"] as const).map((group) => {
                const staged = group === "staged";
                const files = data.status.files
                  .filter((file) =>
                    staged
                      ? file.index !== "." && file.kind !== "conflict"
                      : file.worktree !== "." || file.kind === "conflict",
                  )
                  .filter(
                    (file) =>
                      !fileQuery || file.path.toLowerCase().includes(fileQuery.toLowerCase()),
                  );

                return (
                  <div key={group} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, fontWeight: 600, color: "var(--apple-text-tertiary)", textTransform: "uppercase" }}>
                      <span>{staged ? "Staged for Commit" : "Changes"}</span>
                      <span className="apple-badge">{files.length}</span>
                    </div>

                    {!files.length ? (
                      <div style={{ fontSize: 11, color: "var(--apple-text-tertiary)", padding: "4px 8px" }}>
                        {staged ? "No files staged." : "No unstaged changes."}
                      </div>
                    ) : (
                      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                        {files.map((file) => (
                          <li
                            key={file.path}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "5px 8px",
                              background: "rgba(255, 255, 255, 0.03)",
                              borderRadius: "var(--apple-radius-sm)",
                              border: "1px solid var(--apple-border-subtle)",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", minWidth: 0, flex: 1, gap: 6 }}>
                              <span style={{
                                fontFamily: "monospace",
                                fontSize: 10.5,
                                fontWeight: 700,
                                width: 16,
                                height: 16,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 3,
                                background: file.kind === "conflict"
                                  ? "var(--apple-yellow-soft)"
                                  : staged
                                  ? "var(--apple-green-soft)"
                                  : "var(--apple-orange-soft)",
                                color: file.kind === "conflict"
                                  ? "var(--apple-yellow)"
                                  : staged
                                  ? "var(--apple-green)"
                                  : "var(--apple-orange)",
                              }}>
                                {file.kind === "conflict" ? "!" : file.worktree !== "." ? file.worktree : file.index}
                              </span>
                              <FileIcon filename={file.path} />
                              <span style={{ fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={file.path}>
                                {file.path}
                              </span>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              {file.kind === "conflict" && (
                                <button
                                  className="apple-btn"
                                  style={{ padding: "2px 8px", fontSize: 10, background: "var(--apple-yellow-soft)", color: "var(--apple-yellow)" }}
                                  disabled={disabled}
                                  onClick={() => setConflict(file.path)}
                                >
                                  Resolve (2-Panel)
                                </button>
                              )}
                              <button
                                className="apple-btn"
                                style={{ padding: "2px 8px", fontSize: 10 }}
                                disabled={disabled}
                                onClick={() => mutate({ action: staged ? "unstage" : "stage", path: file.path })}
                              >
                                {staged ? "Unstage" : "Stage"}
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}

              {/* Commit Composer */}
              <form
                className="apple-card"
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await mutate({ action: "commit", message, amend })) {
                    setMessage("");
                    setAmend(false);
                  }
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--apple-text-secondary)", textTransform: "uppercase" }}>
                  Commit Changes
                </div>
                <textarea
                  placeholder="Commit message (summary and description)…"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  style={{
                    width: "100%",
                    minHeight: 70,
                    background: "rgba(0, 0, 0, 0.3)",
                    border: "1px solid var(--apple-border)",
                    borderRadius: "var(--apple-radius-sm)",
                    padding: 8,
                    color: "#fff",
                    fontFamily: "inherit",
                    fontSize: 12,
                    resize: "vertical",
                    outline: "none",
                  }}
                />

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--apple-text-secondary)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={amend}
                      disabled={!data.status.head}
                      onChange={(e) => setAmend(e.target.checked)}
                      style={{ accentColor: "var(--apple-blue)" }}
                    />
                    Amend previous
                  </label>

                  <button
                    type="submit"
                    className="apple-btn primary"
                    disabled={disabled || !message.trim() || (amend && !data.status.head)}
                  >
                    {amend ? "Amend Commit" : "Commit Changes"}
                  </button>
                </div>
              </form>
            </div>
          </aside>
        </main>
      )}

      {/* 2-Panel Conflict Editor Modal Window */}
      {conflict && (
        <ConflictEditor
          key={`${repo}:${conflict}`}
          repo={repo}
          path={conflict}
          mutate={mutate}
          close={() => setConflict("")}
        />
      )}

      {/* Apple macOS Status Bar */}
      <footer className="apple-bottom-bar" style={{ fontSize: `${zoom}%` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span>● Commits: {visibleCommits.length}</span>
          <span>● Branches: {localBranches.length}</span>
          <span>● Changes: {data?.status.files.length ?? 0}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button className="apple-btn" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => setZoom((v) => Math.max(80, v - 10))}>-</button>
          <button className="apple-btn" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => setZoom(100)}>{zoom}%</button>
          <button className="apple-btn" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => setZoom((v) => Math.min(130, v + 10))}>+</button>
        </div>
      </footer>
    </>
  );
}
