import { useMemo, useRef, useState } from "react";
import type { Snapshot } from "../../../src/shared/messages";
import { layout } from "../graph/layout";
import { CommitDetails } from "./CommitDetails";
import { Icon } from "./Icon";

// Refined, crisp graph lane colors matching VS Code dark themes
const GRAPH_COLORS = [
  "#3794ff", // VS Code Blue
  "#3fb950", // Green
  "#f0883e", // Orange
  "#bc8cff", // Purple
  "#39c5cf", // Cyan/Teal
  "#e3b341", // Amber
  "#f778ba", // Pink
  "#79c0ff", // Sky
  "#f85149", // Red
  "#56d364", // Mint
];

const color = (lane: number) => GRAPH_COLORS[lane % GRAPH_COLORS.length];
const BRANCH_COL_WIDTH = 164;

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

  const svgTotalWidth = Math.max(width * laneWidth + 22, 60);

  return (
    <>
      {/* GitKraken WIP row */}
      {wip && (
        <div
          className={`app-wip-banner${!selected ? " selected" : ""}`}
          onClick={() => select("")}
          title="Uncommitted changes in working tree"
          style={{
            padding: "0 12px 0 0",
            background: !selected
              ? `linear-gradient(90deg, rgba(57, 197, 207, 0.22) 0px, rgba(57, 197, 207, 0.14) ${BRANCH_COL_WIDTH + svgTotalWidth}px, rgba(57, 197, 207, 0.05) 100%)`
              : `linear-gradient(90deg, rgba(57, 197, 207, 0.12) 0px, rgba(57, 197, 207, 0.08) ${BRANCH_COL_WIDTH + svgTotalWidth}px, transparent 100%)`,
            borderBottom: "1px solid rgba(57, 197, 207, 0.25)",
          }}
        >
          <div style={{ width: BRANCH_COL_WIDTH, flexShrink: 0, paddingLeft: 12, paddingRight: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: "2px 8px",
              borderRadius: 3,
              background: "rgba(57, 197, 207, 0.18)",
              color: "#39c5cf",
              border: "1px solid rgba(57, 197, 207, 0.45)",
              letterSpacing: "0.03em",
            }}>
              // WIP
            </span>
          </div>
          <div style={{ width: svgTotalWidth, flexShrink: 0, display: "flex", alignItems: "center", paddingLeft: 6 }}>
            <div style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              border: "2px dashed #39c5cf",
              display: "inline-block",
            }} />
          </div>
          <div style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: "100%",
            paddingLeft: 10,
            borderLeft: "2px solid #39c5cf",
          }}>
            <span style={{ fontWeight: 600, fontSize: 12, color: "#39c5cf" }}>
              Working Directory
            </span>
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 10.5,
              padding: "1px 8px",
              background: "rgba(57, 197, 207, 0.14)",
              borderRadius: 3,
              fontWeight: 600,
              color: "var(--vscode-editor-foreground, #cccccc)",
              border: "1px solid rgba(57, 197, 207, 0.3)",
            }}>
              <Icon name="edit" size={11} />
              {data.status.files.length} changed file{data.status.files.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      )}

      {/* Column Headers: BRANCH / TAG | GRAPH | COMMIT MESSAGE | AUTHOR | DATE | SHA */}
      <div className="app-graph-header" style={{ padding: "0 12px 0 0" }}>
        <span style={{ width: BRANCH_COL_WIDTH, flexShrink: 0, paddingLeft: 12 }}>Branch / Tag</span>
        <span style={{ width: svgTotalWidth, flexShrink: 0, paddingLeft: 4 }}>Graph</span>
        <span style={{ flex: 1, minWidth: 160, paddingLeft: 10 }}>Commit Message</span>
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
            const hasRefs = Boolean(isHead || (branchList && branchList.length > 0));
            const nodeColor = color(row.lane);
            const dividerX = BRANCH_COL_WIDTH + svgTotalWidth;
            const nodeX = BRANCH_COL_WIDTH + x(row.lane);

            const rowShade = isSelected
              ? `linear-gradient(90deg, ${nodeColor}26 0px, ${nodeColor}22 ${dividerX}px, rgba(14, 99, 156, 0.14) ${dividerX + 1}px)`
              : hasRefs
                ? `linear-gradient(90deg, transparent 0px, ${nodeColor}16 14px, ${nodeColor}22 ${BRANCH_COL_WIDTH}px, ${nodeColor}18 ${dividerX}px, transparent ${dividerX + 2}px)`
                : `linear-gradient(90deg, transparent ${Math.max(0, nodeX - 8)}px, ${nodeColor}16 ${nodeX}px, ${nodeColor}10 ${dividerX}px, transparent ${dividerX + 2}px)`;

            return (
              <div key={commit.sha} style={{ display: "flex", flexDirection: "column" }}>
                {/* Commit Row button with branch-to-message color shading */}
                <button
                  type="button"
                  className={`app-commit-row${isSelected ? " selected" : ""}`}
                  onClick={() => select(isSelected ? "" : commit.sha)}
                  title={`${commit.sha}\n${commit.subject}\nAuthor: ${commit.author}`}
                  style={{
                    height: rowHeight,
                    background: rowShade,
                  }}
                >
                  {/* BRANCH / TAG Column (GitKraken style on the left) */}
                  <div style={{
                    width: BRANCH_COL_WIDTH,
                    flexShrink: 0,
                    paddingLeft: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    overflow: "hidden",
                  }}>
                    {hasRefs && (
                      <>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0, overflow: "hidden" }}>
                          {branchList && branchList.length > 0 ? (
                            branchList.slice(0, 2).map((branch) => {
                              const activeHere = isHead && !branch.remote;
                              return (
                                <span
                                  key={branch.ref}
                                  title={`${branch.ref}${activeHere ? " (HEAD)" : ""}`}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    padding: "2px 7px",
                                    borderRadius: 3,
                                    fontSize: 10.5,
                                    fontWeight: 600,
                                    lineHeight: 1.25,
                                    maxWidth: branchList.length > 1 ? 72 : 138,
                                    overflow: "hidden",
                                    background: activeHere ? `${nodeColor}3d` : `${nodeColor}24`,
                                    color: "#f1f5f9",
                                    border: `1px solid ${activeHere ? nodeColor : `${nodeColor}70`}`,
                                    flexShrink: 0,
                                  }}
                                >
                                  <span style={{
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}>
                                    {branch.remote ? "origin/" : ""}
                                    {branch.name}
                                  </span>
                                  <Icon
                                    name={branch.remote ? "remote" : "branch"}
                                    size={10}
                                    style={{ color: nodeColor }}
                                  />
                                </span>
                              );
                            })
                          ) : (
                            <span
                              title="Detached HEAD"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "2px 7px",
                                borderRadius: 3,
                                fontSize: 10.5,
                                fontWeight: 600,
                                background: `${nodeColor}30`,
                                color: "#ffffff",
                                border: `1px solid ${nodeColor}`,
                              }}
                            >
                              HEAD
                            </span>
                          )}
                          {branchList && branchList.length > 2 && (
                            <span style={{ fontSize: 9.5, color: "var(--gfg-text-secondary)", flexShrink: 0 }}>
                              +{branchList.length - 2}
                            </span>
                          )}
                        </div>
                        {/* Horizontal connector line from Branch/Tag box into the SVG graph */}
                        <div style={{
                          flex: 1,
                          minWidth: 6,
                          height: 1,
                          background: `${nodeColor}66`,
                        }} />
                      </>
                    )}
                  </div>

                  <svg
                    aria-hidden="true"
                    width={svgTotalWidth}
                    height={rowHeight}
                    style={{ flexShrink: 0, display: "block" }}
                  >
                    {/* Horizontal branch tag connector inside graph up to commit dot */}
                    {hasRefs && (
                      <line
                        x1={0}
                        y1={cy}
                        x2={x(row.lane)}
                        y2={cy}
                        stroke={nodeColor}
                        strokeOpacity={0.45}
                        strokeWidth={1.25}
                      />
                    )}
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
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    paddingLeft: 10,
                    borderLeft: `2px solid ${nodeColor}`,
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
                          >
                            <Icon name="plus" size={12} />
                            <span>Branch</span>
                          </button>
                        </form>

                        <button
                          type="button"
                          className="app-btn"
                          onClick={() => select("")}
                        >
                          <Icon name="close" size={12} />
                          <span>Close</span>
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
