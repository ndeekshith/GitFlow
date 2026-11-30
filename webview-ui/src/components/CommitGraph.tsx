import { useEffect, useMemo, useRef, useState } from "react";
import type { Snapshot } from "../../../src/shared/messages";
import { layout } from "../graph/layout";
import { CommitDetails } from "./CommitDetails";

// Apple-inspired refined, vibrant graph colors
const APPLE_GRAPH_COLORS = [
  "#0a84ff", // Apple Blue
  "#30d158", // Apple Green
  "#ff9f0a", // Apple Orange
  "#bf5af2", // Apple Purple
  "#64d2ff", // Apple Teal
  "#ffd60a", // Apple Yellow
  "#ff375f", // Apple Pink
  "#5e5ce6", // Apple Indigo
  "#ff453a", // Apple Red
  "#34c759", // Mint / Green
];

const color = (lane: number) => APPLE_GRAPH_COLORS[lane % APPLE_GRAPH_COLORS.length];

export function CommitGraph({
  data,
  commits,
  selected,
  select,
  wip,
  showAuthor,
  showDate,
  showSha,
  scale,
  repo,
  mutate,
}: {
  data: Snapshot;
  commits?: Snapshot["commits"];
  selected: string;
  select: (sha: string) => void;
  wip: boolean;
  showAuthor: boolean;
  showDate: boolean;
  showSha: boolean;
  scale: number;
  repo: string;
  mutate: (m: any) => Promise<boolean>;
}) {
  const rowHeight = Math.max(30, Math.round(36 * (scale / 100)));
  const laneWidth = Math.max(14, Math.round(18 * (scale / 100)));
  const cy = Math.round(rowHeight / 2);
  const x = (lane: number) => 12 + lane * laneWidth;

  const viewport = useRef<HTMLDivElement>(null);
  const source = commits ?? data.commits;
  const { rows, width } = useMemo(() => layout(source), [source]);

  const [newBranchInput, setNewBranchInput] = useState("");

  const labels = useMemo(() => {
    const bySha = new Map<string, typeof data.branches>();
    for (const branch of data.branches) {
      const current = bySha.get(branch.sha) ?? [];
      current.push(branch);
      bySha.set(branch.sha, current);
    }
    return bySha;
  }, [data.branches]);

  const svgTotalWidth = Math.max(width * laneWidth + 18, 55);

  return (
    <>
      {/* GitKraken WIP row */}
      {wip && (
        <div
          className={`app-wip-banner${!selected ? " selected" : ""}`}
          onClick={() => select("")}
          title="Uncommitted changes in working tree"
          style={{
            background: !selected
              ? "linear-gradient(90deg, rgba(0, 206, 201, 0.22) 0%, rgba(0, 206, 201, 0.1) 100%)"
              : "linear-gradient(90deg, rgba(0, 206, 201, 0.12) 0%, transparent 100%)",
            borderBottom: "1px solid rgba(0, 206, 201, 0.3)",
          }}
        >
          <div style={{ width: 140, flexShrink: 0, paddingRight: 8, display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
            <span style={{
              fontSize: 10,
              fontWeight: 700,
              padding: "2px 8px",
              borderRadius: 4,
              background: "rgba(0, 206, 201, 0.25)",
              color: "#00cec9",
              border: "1px solid rgba(0, 206, 201, 0.5)",
              letterSpacing: "0.03em",
            }}>
              // WIP
            </span>
          </div>
          <div style={{ width: svgTotalWidth, flexShrink: 0, display: "flex", alignItems: "center", paddingLeft: 12 }}>
            <div style={{
              width: 14,
              height: 14,
              borderRadius: "50%",
              border: "2px dashed #00cec9",
              display: "inline-block",
            }} />
          </div>
          <div style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 8,
            paddingLeft: 8,
            borderLeft: "2px solid #00cec9",
            marginLeft: 4,
          }}>
            <span style={{ fontWeight: 600, fontSize: 12, color: "#00cec9" }}>
              Working Directory
            </span>
            <span style={{
              fontSize: 10.5,
              padding: "2px 8px",
              background: "rgba(0, 206, 201, 0.18)",
              borderRadius: 12,
              fontWeight: 600,
              color: "#e2e8f0",
              border: "1px solid rgba(0, 206, 201, 0.3)",
            }}>
              ✏️ {data.status.files.length} changed file{data.status.files.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      )}

      {/* Column Headers: BRANCH / TAG | GRAPH | COMMIT MESSAGE | AUTHOR | DATE | SHA */}
      <div className="app-graph-header">
        <span style={{ width: 140, flexShrink: 0, paddingLeft: 12 }}>Branch / Tag</span>
        <span style={{ width: svgTotalWidth, flexShrink: 0 }}>Graph</span>
        <span style={{ flex: 1, minWidth: 160, paddingLeft: 8 }}>Commit Message</span>
        {showAuthor && <span style={{ width: 140, flexShrink: 0 }}>Author</span>}
        {showDate && <span style={{ width: 110, flexShrink: 0 }}>Date</span>}
        {showSha && <span style={{ width: 75, flexShrink: 0, textAlign: "right", paddingRight: 8 }}>SHA</span>}
      </div>

      <div className="app-graph-scroll-area" ref={viewport}>
        <div>
          {source.map((commit, index) => {
            const row = rows[index];
            const isHead = data.status.head === commit.sha;
            const isSelected = selected === commit.sha;
            const branchList = labels.get(commit.sha);
            const nodeColor = color(row.lane);

            return (
              <div key={commit.sha} style={{ display: "flex", flexDirection: "column" }}>
                {/* Commit Row button with subtle lane tint */}
                <button
                  type="button"
                  className={`app-commit-row${isSelected ? " selected" : ""}`}
                  onClick={() => select(isSelected ? "" : commit.sha)}
                  title={`${commit.sha}\n${commit.subject}\nAuthor: ${commit.author}`}
                  style={{
                    height: rowHeight,
                    background: isSelected
                      ? `${nodeColor}28`
                      : `linear-gradient(90deg, ${nodeColor}0d 0%, ${nodeColor}05 140px, transparent 350px)`,
                  }}
                >
                  {/* BRANCH / TAG Column (GitKraken style on the left) */}
                  <div style={{
                    width: 140,
                    flexShrink: 0,
                    paddingRight: 8,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 4,
                    overflow: "hidden",
                  }}>
                    {isHead && (
                      <span className="app-pill head" style={{ fontSize: 9.5 }}>
                        HEAD
                      </span>
                    )}
                    {branchList?.map((branch) => (
                      <span
                        key={branch.ref}
                        className={`app-pill ${branch.remote ? "remote" : "branch"}`}
                        title={branch.ref}
                        style={{
                          fontSize: 10,
                          maxWidth: 120,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          background: `${nodeColor}22`,
                          color: nodeColor,
                          border: `1px solid ${nodeColor}66`,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <span style={{ fontSize: 9 }}>⎇</span>
                        {branch.remote ? "origin/" : ""}
                        {branch.name}
                      </span>
                    ))}
                  </div>

                  <svg
                    aria-hidden="true"
                    width={svgTotalWidth}
                    height={rowHeight}
                    style={{ flexShrink: 0, display: "block" }}
                  >
                    {/* Incoming line */}
                    {row.incoming && (
                      <line
                        x1={x(row.lane)}
                        y1={0}
                        x2={x(row.lane)}
                        y2={cy}
                        stroke={nodeColor}
                        strokeWidth={2.5}
                      />
                    )}

                    {/* Edge connections */}
                    {row.edges.map(({ from, to, color: edgeColor }, edgeIndex) => {
                      const startX = x(from);
                      const finishX = x(to);
                      const strokeC = color(edgeColor);

                      if (from === row.lane) {
                        if (startX === finishX) {
                          return (
                            <line
                              key={edgeIndex}
                              x1={startX}
                              y1={cy}
                              x2={finishX}
                              y2={rowHeight}
                              stroke={strokeC}
                              strokeWidth={2.5}
                            />
                          );
                        }
                        const pathData = `M ${startX} ${cy} C ${startX} ${cy + 12}, ${finishX} ${cy - 2}, ${finishX} ${rowHeight}`;
                        return (
                          <path
                            key={edgeIndex}
                            d={pathData}
                            fill="none"
                            stroke={strokeC}
                            strokeWidth={2.5}
                            strokeLinecap="round"
                          />
                        );
                      }

                      return (
                        <line
                          key={edgeIndex}
                          x1={startX}
                          y1={0}
                          x2={finishX}
                          y2={rowHeight}
                          stroke={strokeC}
                          strokeWidth={2}
                          opacity={0.8}
                        />
                      );
                    })}

                    {/* Glow ring for HEAD or Selected commit */}
                    {(isHead || isSelected) && (
                      <circle
                        cx={x(row.lane)}
                        cy={cy}
                        r={8}
                        fill="none"
                        stroke={isHead ? "#64d2ff" : "#0a84ff"}
                        strokeWidth={1.5}
                        strokeOpacity={0.8}
                      />
                    )}

                    {/* Commit node dot */}
                    <circle
                      cx={x(row.lane)}
                      cy={cy}
                      r={isHead ? 5.5 : 4.5}
                      fill={isSelected ? "#ffffff" : nodeColor}
                      stroke="#16181d"
                      strokeWidth={1.5}
                    />

                    {/* Core dot for HEAD */}
                    {isHead && (
                      <circle cx={x(row.lane)} cy={cy} r={2} fill="#16181d" />
                    )}
                  </svg>

                  {/* Commit message with colored lane border like GitKraken */}
                  <div style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    paddingLeft: 8,
                    borderLeft: `2px solid ${nodeColor}88`,
                    marginLeft: 4,
                  }}>
                    <span style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontWeight: 500,
                      fontSize: 12,
                      color: "var(--vscode-editor-foreground, #cccccc)",
                    }}>
                      {commit.subject}
                    </span>
                  </div>

                  {showAuthor && (
                    <span style={{ width: 140, flexShrink: 0, fontSize: 11.5, color: "var(--gfg-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {commit.author}
                    </span>
                  )}
                  {showDate && (
                    <span style={{ width: 110, flexShrink: 0, fontSize: 11, color: "var(--gfg-text-tertiary)" }}>
                      {commit.date.slice(0, 10)}
                    </span>
                  )}
                  {showSha && (
                    <code style={{ width: 75, flexShrink: 0, fontFamily: "monospace", fontSize: 11, color: "var(--gfg-teal)", textAlign: "right", paddingRight: 8 }}>
                      {commit.sha.slice(0, 7)}
                    </code>
                  )}
                </button>

                {/* INLINE COMMIT DETAILS IN GRAPH ITSELF */}
                {isSelected && (
                  <div className="app-inline-details-card">
                    <div className="app-inline-details-header">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>
                          Commit Details
                        </span>
                        <code style={{
                          fontSize: 11,
                          fontFamily: "monospace",
                          background: "rgba(0, 206, 201, 0.15)",
                          color: "var(--gfg-teal)",
                          padding: "2px 8px",
                          borderRadius: 6,
                          border: "1px solid rgba(0, 206, 201, 0.3)",
                        }}>
                          {commit.sha}
                        </code>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <form
                          style={{ display: "flex", gap: 6 }}
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (newBranchInput.trim()) {
                              if (await mutate({ action: "branch", name: newBranchInput.trim(), sha: commit.sha })) {
                                setNewBranchInput("");
                              }
                            }
                          }}
                        >
                          <input
                            placeholder="Create branch at this commit…"
                            value={newBranchInput}
                            onChange={(e) => setNewBranchInput(e.target.value)}
                            style={{
                              background: "rgba(0, 0, 0, 0.4)",
                              border: "1px solid var(--gfg-border)",
                              borderRadius: 6,
                              padding: "3px 8px",
                              color: "#fff",
                              fontSize: 11,
                              outline: "none",
                              width: 190,
                            }}
                          />
                          <button
                            type="submit"
                            className="app-btn"
                            disabled={!newBranchInput.trim()}
                            style={{ padding: "3px 8px", fontSize: 11 }}
                          >
                            + Branch
                          </button>
                        </form>

                        <button
                          type="button"
                          className="app-btn"
                          style={{ padding: "3px 8px", fontSize: 11 }}
                          onClick={() => select("")}
                        >
                          ✕ Close
                        </button>
                      </div>
                    </div>

                    <div className="app-inline-details-body">
                      <CommitDetails repo={repo} sha={commit.sha} mutate={mutate} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
