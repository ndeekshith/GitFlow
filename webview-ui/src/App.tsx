import { useEffect, useRef, useState } from "react";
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

  // Draggable panel widths
  const [leftWidth, setLeftWidth] = useState(250);
  const [rightWidth, setRightWidth] = useState(320);
  const isDraggingLeft = useRef(false);
  const isDraggingRight = useRef(false);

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

  // Handle panel resizing via drag
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingLeft.current) {
        setLeftWidth(Math.max(160, Math.min(480, e.clientX)));
      } else if (isDraggingRight.current) {
        const offsetFromRight = window.innerWidth - e.clientX;
        setRightWidth(Math.max(200, Math.min(600, offsetFromRight)));
      }
    };

    const handleMouseUp = () => {
      isDraggingLeft.current = false;
      isDraggingRight.current = false;
      document.body.style.cursor = "default";
      document.body.style.userSelect = "auto";
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  return (
    <>
      {/* 1. Header Bar (Clean, no 3 dots, Git icon) */}
      <header className="app-top-bar">
        <div className="app-brand-group">
          <div className="app-brand-icon-box" title="GitFlow Graph">
            <Icon name="git" />
          </div>

          <div className="app-brand-title">
            <span>GitFlow</span>
            <span className="app-brand-badge">Graph</span>
          </div>

          {/* Repo Picker */}
          <div className="app-repo-picker" title="Switch Workspace Repository">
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

        {/* Central Segmented Toolbar */}
        <div className="app-segmented-toolbar">
          <button
            className="app-segmented-btn"
            disabled={writing}
            onClick={refresh}
            title="Refresh repository"
          >
            <Icon name="refresh" />
            <span>Sync</span>
          </button>

          <button
            className="app-segmented-btn"
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "pull" })}
            title="Pull changes from remote"
          >
            <Icon name="pull" />
            <span>Pull</span>
          </button>

          <button
            className="app-segmented-btn"
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "push" })}
            title="Push commits to remote"
          >
            <Icon name="push" />
            <span>Push</span>
          </button>

          <button
            className="app-segmented-btn"
            disabled={!data || disabled || !data.status.files.length}
            onClick={() => void mutate({ action: "stash" })}
            title="Stash working tree changes"
          >
            <Icon name="stash" />
            <span>Stash</span>
          </button>

          <button
            className="app-segmented-btn"
            disabled={!data || disabled}
            onClick={() => void mutate({ action: "stashPop" })}
            title="Pop latest stash"
          >
            <Icon name="stash" />
            <span>Pop Stash</span>
          </button>

          <button
            className={`app-segmented-btn${data?.status.files.length ? " highlight" : ""}`}
            disabled={!data}
            onClick={() => setSelected("")}
            title="Working directory uncommitted changes"
          >
            <Icon name="commit" />
            <span>Changes ({data?.status.files.length ?? 0})</span>
          </button>

          <button
            className="app-segmented-btn"
            disabled={!repo}
            onClick={() => void terminal()}
            title="Open Integrated Terminal"
          >
            <Icon name="terminal" />
            <span>Terminal</span>
          </button>
        </div>

        {/* Right Active Branch Capsule */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          {(busy || writing) && (
            <span style={{ fontSize: 11, color: "var(--gfg-teal)" }}>
              {writing ? "Updating git…" : "Syncing…"}
            </span>
          )}

          {data?.status.branch && (
            <div className="app-branch-capsule" title="Current Active Branch">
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
          background: "var(--gfg-red-soft)",
          borderBottom: "1px solid rgba(255, 69, 58, 0.3)",
          color: "var(--gfg-red)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 12,
        }}>
          <span>{error}</span>
          <button className="app-btn" onClick={dismiss} style={{ padding: "2px 8px", fontSize: 11 }}>
            Dismiss
          </button>
        </div>
      )}

      {!data && !busy && !error && (
        <div style={{ padding: "60px", textAlign: "center", color: "var(--gfg-text-secondary)" }}>
          <h3>Open a Git Repository</h3>
          <p>Open a folder containing a Git working tree to visualize branches and history.</p>
        </div>
      )}

      {data && (
        <main className="app-workspace-layout">
          {/* =========================================================
              LEFT SIDEBAR: Draggable Width
              ========================================================= */}
          <aside
            className="app-sidebar-left"
            style={{ width: leftWidth }}
            aria-label="Branches & Remotes"
          >
            <div className="app-sidebar-search">
              <div className="app-search-field">
                <Icon name="search" />
                <input
                  aria-label="Filter branches"
                  placeholder="Search branches…"
                  value={branchQuery}
                  onChange={(e) => setBranchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Branches List */}
            <div style={{ overflowY: "auto", flex: 1 }}>
              <div>
                <div
                  className="app-section-header"
                  onClick={() => setLocalExpanded(!localExpanded)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Icon name={localExpanded ? "chevronDown" : "chevronRight"} />
                    <span>Branches</span>
                  </div>
                  <span className="app-badge">{localBranches.length}</span>
                </div>

                {localExpanded && (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                    {localBranches
                      .filter((b) => !branchQuery || b.name.toLowerCase().includes(branchQuery.toLowerCase()))
                      .map((branch) => {
                        const isCurrent = data.status.branch === branch.name;
                        return (
                          <li
                            key={branch.ref}
                            className={`app-sidebar-item${isCurrent ? " current" : ""}`}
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

                            <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                              {!isCurrent && (
                                <button
                                  className="app-btn"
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
                                  className="app-btn danger"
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

              {/* Remotes List */}
              <div>
                <div
                  className="app-section-header"
                  onClick={() => setRemoteExpanded(!remoteExpanded)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Icon name={remoteExpanded ? "chevronDown" : "chevronRight"} />
                    <span>Remotes</span>
                  </div>
                  <span className="app-badge">{remoteBranches.length}</span>
                </div>

                {remoteExpanded && (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                    {remoteBranches
                      .filter((b) => !branchQuery || b.name.toLowerCase().includes(branchQuery.toLowerCase()))
                      .map((branch) => (
                        <li key={branch.ref} className="app-sidebar-item" title={branch.ref}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <Icon name="remote" />
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {branch.name}
                            </span>
                          </div>
                        </li>
                      ))}
                  </ul>
                )}
              </div>

              {/* Merge Tool Accordion */}
              <div>
                <div
                  className="app-section-header"
                  onClick={() => setMergeExpanded(!mergeExpanded)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Icon name={mergeExpanded ? "chevronDown" : "chevronRight"} />
                    <span>Merge Tool</span>
                  </div>
                </div>

                {mergeExpanded && (
                  <div style={{ padding: "8px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                    <select
                      className="app-select-dark"
                      style={{ width: "100%", maxWidth: "100%" }}
                      value={mergeSource}
                      onChange={(e) => setMergeSource(e.target.value)}
                    >
                      <option value="">Source Branch</option>
                      {localBranches.map((item) => (
                        <option key={item.ref} value={item.name}>{item.name}</option>
                      ))}
                    </select>

                    <select
                      className="app-select-dark"
                      style={{ width: "100%", maxWidth: "100%" }}
                      value={mergeTarget}
                      onChange={(e) => setMergeTarget(e.target.value)}
                    >
                      <option value="">Target Branch</option>
                      {localBranches.map((item) => (
                        <option key={item.ref} value={item.name}>{item.name}</option>
                      ))}
                    </select>

                    <button
                      className="app-btn primary"
                      style={{ marginTop: 4, width: "100%" }}
                      disabled={disabled || !mergeSource || !mergeTarget || mergeSource === mergeTarget}
                      onClick={() => void mutate({ action: "merge", source: mergeSource, target: mergeTarget })}
                    >
                      Merge Branches
                    </button>
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* Left Draggable Resizer Handle */}
          <div
            className="app-resizer-handle"
            onMouseDown={(e) => {
              e.preventDefault();
              isDraggingLeft.current = true;
              document.body.style.cursor = "col-resize";
              document.body.style.userSelect = "none";
            }}
            title="Drag to resize branch sidebar"
          />

          {/* =========================================================
              CENTER AREA: Commit Graph + INLINE Details
              ========================================================= */}
          <section className="app-center-graph" aria-label="Interactive Graph History">
            {/* Filter Subbar */}
            <div className="app-graph-subbar">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, color: "var(--gfg-text-tertiary)", fontWeight: 600 }}>AUTHOR:</span>
                <select
                  className="app-select-dark"
                  value={authorFilter}
                  onChange={(e) => setAuthorFilter(e.target.value)}
                  aria-label="Filter by author"
                >
                  <option value="">All Authors ({authors.length})</option>
                  {authors.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>

                <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 4 }}>
                  <span style={{ fontSize: 11, color: "var(--gfg-text-tertiary)" }}>Scale:</span>
                  <input
                    type="range"
                    min={80}
                    max={130}
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    style={{ width: 60, cursor: "pointer", accentColor: "var(--gfg-blue)" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--gfg-text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showAuthor}
                    onChange={(e) => setShowAuthor(e.target.checked)}
                    style={{ accentColor: "var(--gfg-blue)" }}
                  />
                  Author
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--gfg-text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showDate}
                    onChange={(e) => setShowDate(e.target.checked)}
                    style={{ accentColor: "var(--gfg-blue)" }}
                  />
                  Date
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--gfg-text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={showSha}
                    onChange={(e) => setShowSha(e.target.checked)}
                    style={{ accentColor: "var(--gfg-blue)" }}
                  />
                  SHA
                </label>
              </div>
            </div>

            {/* Commit Graph */}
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
              <div style={{ padding: "6px 14px", borderTop: "1px solid var(--gfg-border)", textAlign: "center", flexShrink: 0 }}>
                <button
                  className="app-btn"
                  disabled={busy || paging}
                  onClick={more}
                  style={{ fontSize: 11, padding: "3px 14px" }}
                >
                  {paging ? "Loading…" : "Load More Commits"}
                </button>
              </div>
            )}
          </section>

          {/* Right Draggable Resizer Handle */}
          <div
            className="app-resizer-handle"
            onMouseDown={(e) => {
              e.preventDefault();
              isDraggingRight.current = true;
              document.body.style.cursor = "col-resize";
              document.body.style.userSelect = "none";
            }}
            title="Drag to resize inspector sidebar"
          />

          {/* =========================================================
              RIGHT SIDEBAR: Staging & Changes Inspector
              ========================================================= */}
          <aside
            className="app-sidebar-right"
            style={{ width: rightWidth }}
            aria-label="Working Directory Changes"
          >
            <div className="app-inspector-header">
              <span style={{ fontSize: 12, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Working Tree ({data.status.files.length})
              </span>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Working Tree Clean or Dirty Status */}
              <div className="app-card" style={{ borderLeft: "3px solid var(--gfg-yellow)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--gfg-yellow)" }}>
                    Uncommitted Changes
                  </span>
                  <span className="app-badge">{data.status.files.length}</span>
                </div>
                <div style={{ fontSize: 11, color: "var(--gfg-text-secondary)" }}>
                  {data.status.files.length === 0
                    ? "Working directory clean."
                    : `${data.status.files.length} file(s) modified.`}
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
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, fontWeight: 600, color: "var(--gfg-text-tertiary)", textTransform: "uppercase" }}>
                      <span>{staged ? "Staged" : "Unstaged"}</span>
                      <span className="app-badge">{files.length}</span>
                    </div>

                    {!files.length ? (
                      <div style={{ fontSize: 11, color: "var(--gfg-text-tertiary)", padding: "2px 6px" }}>
                        {staged ? "No files staged." : "No unstaged changes."}
                      </div>
                    ) : (
                      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                        {files.map((file) => (
                          <li
                            key={file.path}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "4px 6px",
                              background: "rgba(255, 255, 255, 0.03)",
                              borderRadius: "var(--gfg-radius-sm)",
                              border: "1px solid var(--gfg-border-subtle)",
                              gap: 6,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", minWidth: 0, flex: 1, gap: 5 }}>
                              <span style={{
                                fontFamily: "monospace",
                                fontSize: 10,
                                fontWeight: 700,
                                width: 15,
                                height: 15,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 3,
                                background: file.kind === "conflict"
                                  ? "var(--gfg-yellow-soft)"
                                  : staged
                                  ? "var(--gfg-green-soft)"
                                  : "var(--gfg-orange-soft)",
                                color: file.kind === "conflict"
                                  ? "var(--gfg-yellow)"
                                  : staged
                                  ? "var(--gfg-green)"
                                  : "var(--gfg-orange)",
                                flexShrink: 0,
                              }}>
                                {file.kind === "conflict" ? "!" : file.worktree !== "." ? file.worktree : file.index}
                              </span>
                              <FileIcon filename={file.path} />
                              <span style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={file.path}>
                                {file.path}
                              </span>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                              {file.kind === "conflict" && (
                                <button
                                  className="app-btn"
                                  style={{ padding: "2px 6px", fontSize: 10, background: "var(--gfg-yellow-soft)", color: "var(--gfg-yellow)" }}
                                  disabled={disabled}
                                  onClick={() => setConflict(file.path)}
                                >
                                  Resolve
                                </button>
                              )}
                              <button
                                className="app-btn"
                                style={{ padding: "2px 6px", fontSize: 10 }}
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
                className="app-card"
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await mutate({ action: "commit", message, amend })) {
                    setMessage("");
                    setAmend(false);
                  }
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--gfg-text-secondary)", textTransform: "uppercase" }}>
                  Commit Changes
                </div>
                <textarea
                  placeholder="Commit message…"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  style={{
                    width: "100%",
                    minHeight: 65,
                    background: "rgba(0, 0, 0, 0.3)",
                    border: "1px solid var(--gfg-border)",
                    borderRadius: "var(--gfg-radius-sm)",
                    padding: 8,
                    color: "#fff",
                    fontFamily: "inherit",
                    fontSize: 12,
                    resize: "vertical",
                    outline: "none",
                  }}
                />

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--gfg-text-secondary)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={amend}
                      disabled={!data.status.head}
                      onChange={(e) => setAmend(e.target.checked)}
                      style={{ accentColor: "var(--gfg-blue)" }}
                    />
                    Amend
                  </label>

                  <button
                    type="submit"
                    className="app-btn primary"
                    disabled={disabled || !message.trim() || (amend && !data.status.head)}
                  >
                    {amend ? "Amend" : "Commit"}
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

      {/* Status Bar */}
      <footer className="app-bottom-bar" style={{ fontSize: `${zoom}%` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span>● Commits: {visibleCommits.length}</span>
          <span>● Branches: {localBranches.length}</span>
          <span>● Changes: {data?.status.files.length ?? 0}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button className="app-btn" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => setZoom((v) => Math.max(80, v - 10))}>-</button>
          <button className="app-btn" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => setZoom(100)}>{zoom}%</button>
          <button className="app-btn" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => setZoom((v) => Math.min(130, v + 10))}>+</button>
        </div>
      </footer>
    </>
  );
}
