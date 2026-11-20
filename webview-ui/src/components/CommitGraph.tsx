import { useEffect, useMemo, useRef, useState } from "react";
import type { Snapshot } from "../../../src/shared/messages";
import { layout } from "../graph/layout";

const colors = [
  "var(--vscode-charts-blue)",
  "var(--vscode-charts-orange)",
  "var(--vscode-charts-green)",
  "var(--vscode-charts-purple)",
  "var(--vscode-charts-yellow)",
  "var(--vscode-charts-red)",
];
const color = (lane: number) => colors[lane % colors.length];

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
}) {
  const rowHeight = Math.max(30, Math.round(38 * (scale / 100)));
  const laneWidth = Math.max(12, Math.round(14 * (scale / 100)));
  const x = (lane: number) => 8 + lane * laneWidth;
  const viewport = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(320);
  const source = commits ?? data.commits;
  const { rows, width } = useMemo(() => layout(source), [source]);
  const labels = useMemo(() => {
    const bySha = new Map<string, typeof data.branches>();
    for (const branch of data.branches) {
      const current = bySha.get(branch.sha) ?? [];
      current.push(branch);
      bySha.set(branch.sha, current);
    }
    return bySha;
  }, [data.branches]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeight(element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const first = Math.max(
    0,
    Math.min(rows.length - 1, Math.floor(top / rowHeight) - 8),
  );
  const end = Math.min(rows.length, first + Math.ceil(height / rowHeight) + 17);
  return (
    <>
      {wip && (
        <button
          className="wip"
          aria-pressed={!selected}
          onClick={() => select("")}
        >
          ◉ WIP — Working tree
        </button>
      )}
      <div className="graphHeader">
        <span style={{ width: width * laneWidth + 2, flexShrink: 0 }}>
          Graph
        </span>
        <span className="graphSubject">Description</span>
        {showAuthor && <span className="graphAuthor">Author</span>}
        {showDate && <span className="graphDate">Date</span>}
        {showSha && <span className="graphHash">Commit</span>}
      </div>
      <div
        className="graphViewport"
        ref={viewport}
        onScroll={(event) => {
          setTop(event.currentTarget.scrollTop);
        }}
      >
        <div style={{ height: rows.length * rowHeight }}>
          <div style={{ paddingTop: first * rowHeight }}>
            {source.slice(first, end).map((commit, visible) => {
              const row = rows[first + visible];
              const head = data.status.head === commit.sha;
              return (
                <button
                  className="graphRow"
                  aria-pressed={selected === commit.sha}
                  key={commit.sha}
                  onClick={() => select(commit.sha)}
                  title={commit.subject}
                >
                  <svg
                    aria-hidden="true"
                    width={width * laneWidth + 2}
                    height={rowHeight}
                  >
                    {row.incoming && (
                      <path
                        d={`M${x(row.lane)} 0V16`}
                        stroke={color(row.lane)}
                      />
                    )}
                    {row.edges.map(({ from, to, color: edgeColor }, edge) => {
                      const start = x(from);
                      const finish = x(to);
                      const path =
                        from === row.lane
                          ? `M${start} 16 C${start} 26 ${finish} 22 ${finish} 32`
                          : `M${start} 0 V32`;
                      return (
                        <path
                          key={edge}
                          d={path}
                          fill="none"
                          stroke={color(edgeColor)}
                          strokeWidth={2}
                        />
                      );
                    })}
                    <circle
                      cx={x(row.lane)}
                      cy={16}
                      r={head ? 5 : 4}
                      fill={color(row.lane)}
                    />
                  </svg>
                  <span className="graphSubject graphDescription">
                    <span className="graphBadges">
                      {head && <span className="graphPill">HEAD</span>}
                      {labels.get(commit.sha)?.map((branch) => (
                        <span
                          className="graphPill"
                          title={branch.ref}
                          key={branch.ref}
                        >
                          {branch.remote ? "↗ " : ""}
                          {branch.name}
                        </span>
                      ))}
                    </span>
                    <span className="graphMessage">{commit.subject}</span>
                  </span>
                  {showAuthor && (
                    <span className="graphAuthor">{commit.author}</span>
                  )}
                  {showDate && (
                    <time className="graphDate" dateTime={commit.date}>
                      {commit.date.slice(0, 10)}
                    </time>
                  )}
                  {showSha && (
                    <code className="graphHash">{commit.sha.slice(0, 8)}</code>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
