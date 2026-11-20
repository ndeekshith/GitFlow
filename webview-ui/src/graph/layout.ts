import type { Commit } from "../../../src/shared/messages";

export interface GraphRow {
  lane: number;
  incoming: boolean;
  edges: { from: number; to: number; color: number }[];
}

export function layout(commits: Pick<Commit, "sha" | "parents">[]): {
  rows: GraphRow[];
  width: number;
} {
  const active = new Map<number, string>();
  const target = new Map<string, number>();
  let width = 1;
  const free = () => {
    let lane = 0;
    while (active.has(lane)) lane++;
    return lane;
  };
  const rows = commits.map(({ sha, parents }) => {
    const previous = target.get(sha);
    const lane = previous ?? free();
    active.delete(lane);
    target.delete(sha);
    const edges = Array.from(active.keys(), (index) => ({
      from: index,
      to: index,
      color: index,
    }));
    for (const [index, parent] of parents.entries()) {
      let next = target.get(parent);
      if (next === undefined) {
        next = index === 0 ? lane : free();
        active.set(next, parent);
        target.set(parent, next);
      }
      edges.push({ from: lane, to: next, color: next });
      width = Math.max(width, next + 1);
    }
    width = Math.max(width, lane + 1);
    return { lane, incoming: previous !== undefined, edges };
  });
  return { rows, width };
}
