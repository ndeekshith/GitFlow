import { useEffect, useRef, useState } from "react";
import { CommitGraph } from "./components/CommitGraph";
import { ConflictEditor } from "./components/ConflictEditor";
import { FileIcon } from "./components/FileIcon";
import { Icon } from "./components/Icon";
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
    notice,
    refresh,
    selectRepo,
    more,
    dismiss,
    dismissNotice,
    mutate,
    openFile,
    openDiff,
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
  const [showCreateBranch, setShowCreateBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");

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
  const activeBranchObj = localBranches.find((item) => item.name === currentBranch);
  const hasUpstream = Boolean(activeBranchObj?.upstream);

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
            disabled={!data || disabled || !currentBranch}
            onClick={() => void mutate({ action: "push", setUpstream: !hasUpstream })}
            title={
              !currentBranch
                ? "Checkout a branch before pushing"
                : hasUpstream
                  ? "Push commits to upstream remote"
                  : `Publish '${currentBranch}' and set upstream on remote`
            }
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
            <Icon name="stashPop" />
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
          padding: "7px 16px",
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

      {/* Appearing Small Success Popup Box */}
      {notice && (
        <div className="app-toast-box" role="status" aria-live="polite">
          <Icon name="check" size={14} style={{ color: "#3fb950" }} />
          <span style={{ flex: 1, lineHeight: 1.35 }}>{notice}</span>
          <button
            type="button"
            className="app-icon-btn"
            onClick={dismissNotice}
            title="Dismiss notification"
          >
            <Icon name="close" size={12} />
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
            <div className="app-sidebar-search" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="app-search-field">
                <Icon name="search" />
                <input
                  aria-label="Filter branches"
                  placeholder="Search branches…"
                  value={branchQuery}
                  onChange={(e) => setBranchQuery(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="app-btn"
                style={{ width: "100%", justifyContent: "center", fontSize: 11 }}
                disabled={disabled}
                onClick={() => setShowCreateBranch((v) => !v)}
                title="Create a new branch and switch to it"
              >
                <Icon name="plus" size={12} />
                <span>Create & Checkout Branch</span>
              </button>

              {showCreateBranch && (
                <form
                  style={{ display: "flex", flexDirection: "column", gap: 5, paddingTop: 2 }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = newBranchName.trim();
                    if (!trimmed) return;
                    if (await mutate({ action: "createBranch", name: trimmed })) {
                      setNewBranchName("");
                      setShowCreateBranch(false);
                    }
                  }}
                >
                  <input
                    autoFocus
                    placeholder="New branch name…"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    style={{
                      width: "100%",
                      background: "var(--vscode-input-background, #3c3c3c)",
                      border: "1px solid var(--vscode-input-border, rgba(255, 255, 255, 0.14))",
                      borderRadius: 4,
                      padding: "4px 8px",
                      color: "var(--vscode-input-foreground, #cccccc)",
                      fontSize: 11.5,
                      outline: "none",
                    }}
                  />
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="submit"
                      className="app-btn primary"
                      style={{ flex: 1, fontSize: 11 }}
                      disabled={disabled || !newBranchName.trim()}
                    >
                      <Icon name="checkout" size={11} />
                      <span>Create & Checkout</span>
                    </button>
                    <button
                      type="button"
                      className="app-btn"
                      style={{ fontSize: 11 }}
                      onClick={() => {
                        setShowCreateBranch(false);
                        setNewBranchName("");
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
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
                                  style={{ height: 20, padding: "0 6px", fontSize: 10 }}
                                  disabled={disabled}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void mutate({ action: "checkout", name: branch.name });
                                  }}
                                  title="Checkout branch"
                                >
                                  <Icon name="checkout" size={11} />
                                  <span>Checkout</span>
                                </button>
                              )}
                              {!isCurrent && (
                                <button
                                  className="app-icon-btn danger"
                                  disabled={disabled}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void mutate({ action: "deleteBranch", name: branch.name });
                                  }}
                                  title="Delete branch"
                                >
                                  <Icon name="delete" size={12} />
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

            <div style={{ flex: 1, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 10 }}>
              {/* Staged & Unstaged Groups */}
              {(["staged", "unstaged"] as const).map((group) => {
                const staged = group === "staged";
                const allGroupFiles = data.status.files.filter((file) =>
                  staged
                    ? file.index !== "." && file.kind !== "conflict"
                    : file.worktree !== "." || file.kind === "conflict",
                );
                const files = allGroupFiles.filter(
                  (file) =>
                    !fileQuery || file.path.toLowerCase().includes(fileQuery.toLowerCase()),
                );

                return (
                  <div key={group} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "2px 4px",
                      fontSize: 11,
                      fontWeight: 700,
                      color: "var(--gfg-text-secondary)",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}>
                      <span>{staged ? "Staged Changes" : "Changes"}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        {allGroupFiles.length > 0 && (
                          <button
                            type="button"
                            className="app-icon-btn"
                            disabled={disabled}
                            onClick={() => void mutate({ action: staged ? "unstageAll" : "stageAll" })}
                            title={staged ? "Unstage All Changes" : "Stage All Changes"}
                          >
                            <Icon name={staged ? "minus" : "plus"} size={14} />
                          </button>
                        )}
                        <span className="app-badge">{files.length}</span>
                      </div>
                    </div>

                    {!files.length ? (
                      <div style={{ fontSize: 11, color: "var(--gfg-text-tertiary)", padding: "2px 6px" }}>
                        {staged ? "No staged changes." : "No unstaged changes."}
                      </div>
                    ) : (
                      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                        {files.map((file) => {
                          const lastSlash = file.path.lastIndexOf("/");
                          const fileName = lastSlash >= 0 ? file.path.slice(lastSlash + 1) : file.path;
                          const dirPath = lastSlash >= 0 ? file.path.slice(0, lastSlash) : "";
                          const statusChar =
                            file.kind === "conflict"
                              ? "!"
                              : file.kind === "untracked"
                                ? "U"
                                : staged
                                  ? file.index
                                  : file.worktree !== "."
                                    ? file.worktree
                                    : file.index;
                          const statusColor =
                            file.kind === "conflict" || statusChar === "D"
                              ? "#f14c4c"
                              : statusChar === "A" || statusChar === "U"
                                ? "#73c991"
                                : "#e2c08d";

                          return (
                            <li key={file.path} className="app-file-row">
                              <div
                                onClick={() => void openDiff(file.path, staged)}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  minWidth: 0,
                                  flex: 1,
                                  gap: 4,
                                  cursor: "pointer",
                                }}
                                title={`${file.path} — Click to inspect changes`}
                              >
                                <FileIcon filename={file.path} />
                                <span style={{ fontSize: 12, color: "var(--vscode-foreground, #cccccc)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {fileName}
                                </span>
                                {dirPath && (
                                  <span style={{ fontSize: 10.5, color: "var(--gfg-text-tertiary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {dirPath}
                                  </span>
                                )}
                              </div>

                              <div className="app-file-actions">
                                {file.kind === "conflict" && (
                                  <button
                                    type="button"
                                    className="app-btn"
                                    style={{ height: 20, padding: "0 6px", fontSize: 10, color: "#ffd60a", borderColor: "rgba(255, 214, 10, 0.35)" }}
                                    disabled={disabled}
                                    onClick={() => setConflict(file.path)}
                                    title="Open 2-Panel Conflict Resolver"
                                  >
                                    <Icon name="merge" size={11} />
                                    <span>Resolve</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="app-icon-btn"
                                  disabled={disabled}
                                  onClick={() => void openFile(file.path)}
                                  title="Open File Preview"
                                >
                                  <Icon name="preview" size={13} />
                                </button>
                                {!staged && (
                                  <button
                                    type="button"
                                    className="app-icon-btn danger"
                                    disabled={disabled}
                                    onClick={() =>
                                      void mutate({
                                        action: "discard",
                                        path: file.path,
                                        kind: file.kind,
                                        originalPath: file.originalPath,
                                      })
                                    }
                                    title="Discard Changes"
                                  >
                                    <Icon name="discard" size={13} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="app-icon-btn"
                                  disabled={disabled}
                                  onClick={() =>
                                    void mutate({
                                      action: staged ? "unstage" : "stage",
                                      path: file.path,
                                      originalPath: file.originalPath,
                                    })
                                  }
                                  title={staged ? "Unstage Changes" : "Stage Changes"}
                                >
                                  <Icon name={staged ? "minus" : "plus"} size={13} />
                                </button>
                                <span
                                  style={{
                                    fontFamily: "monospace",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    width: 14,
                                    textAlign: "center",
                                    color: statusColor,
                                    userSelect: "none",
                                  }}
                                  title={`Git status: ${statusChar}`}
                                >
                                  {statusChar}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}

              {/* Clean VS Code Style Commit Composer */}
              {(() => {
                const stagedCount = data.status.files.filter(
                  (f) => f.index !== "." && f.kind !== "conflict",
                ).length;
                return (
                  <form
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      marginTop: 4,
                      background: "var(--vscode-sideBarSectionHeader-background, rgba(255, 255, 255, 0.03))",
                      border: "1px solid var(--gfg-border)",
                      borderRadius: 6,
                      padding: 10,
                    }}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await mutate({ action: "commit", message, amend })) {
                        setMessage("");
                        setAmend(false);
                      }
                    }}
                  >
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: 11,
                      fontWeight: 700,
                      color: "var(--vscode-foreground, #cccccc)",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Icon name="commit" size={13} />
                        Commit Changes
                      </span>
                      {stagedCount > 0 && (
                        <span style={{
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "1px 6px",
                          borderRadius: 3,
                          background: "rgba(48, 209, 88, 0.16)",
                          color: "#73c991",
                          border: "1px solid rgba(48, 209, 88, 0.35)",
                        }}>
                          {stagedCount} staged
                        </span>
                      )}
                    </div>

                    <textarea
                      placeholder="Message (Ctrl+Enter to commit)"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                          e.preventDefault();
                          if (!disabled && message.trim()) {
                            void mutate({ action: "commit", message, amend }).then((ok) => {
                              if (ok) {
                                setMessage("");
                                setAmend(false);
                              }
                            });
                          }
                        }
                      }}
                      style={{
                        width: "100%",
                        minHeight: 72,
                        background: "var(--vscode-input-background, #3c3c3c)",
                        border: "1px solid var(--vscode-input-border, rgba(255, 255, 255, 0.14))",
                        borderRadius: 4,
                        padding: "7px 9px",
                        color: "var(--vscode-input-foreground, #cccccc)",
                        fontFamily: "var(--vscode-font-family, inherit)",
                        fontSize: 12,
                        lineHeight: 1.45,
                        resize: "vertical",
                        outline: "none",
                      }}
                    />

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <label style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 11,
                        color: "var(--gfg-text-secondary)",
                        cursor: "pointer",
                        userSelect: "none",
                      }}>
                        <input
                          type="checkbox"
                          checked={amend}
                          disabled={!data.status.head}
                          onChange={(e) => setAmend(e.target.checked)}
                          style={{ accentColor: "var(--gfg-blue)", cursor: "pointer" }}
                        />
                        Amend
                      </label>

                      <button
                        type="submit"
                        className="app-btn primary"
                        disabled={disabled || !message.trim() || (amend && !data.status.head)}
                        style={{ height: 26, padding: "0 12px", fontSize: 11.5, fontWeight: 600 }}
                      >
                        <Icon name="check" size={13} />
                        <span>{amend ? "Amend" : "Commit"}</span>
                      </button>
                    </div>
                  </form>
                );
              })()}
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
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Icon name="commit" size={12} /> Commits: {visibleCommits.length}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Icon name="branch" size={12} /> Branches: {localBranches.length}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Icon name="diff" size={12} /> Changes: {data?.status.files.length ?? 0}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button className="app-icon-btn" title="Zoom Out" onClick={() => setZoom((v) => Math.max(80, v - 10))}>
            <Icon name="minus" size={12} />
          </button>
          <button className="app-btn" style={{ height: 20, padding: "0 6px", fontSize: 10 }} onClick={() => setZoom(100)}>{zoom}%</button>
          <button className="app-icon-btn" title="Zoom In" onClick={() => setZoom((v) => Math.min(130, v + 10))}>
            <Icon name="plus" size={12} />
          </button>
        </div>
      </footer>
    </>
  );
}
