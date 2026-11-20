import { expect, it } from "vitest";
import { layout } from "./layout";

const graph = (...lines: string[]) =>
  layout(
    lines.map((line) => {
      const [sha, ...parents] = line.split(" ");
      return { sha, parents };
    }),
  );

it("keeps a linear 10,000-commit history in one lane", () => {
  const count = 10_000;
  const { rows, width } = graph(
    ...Array.from({ length: count }, (_, i) =>
      i === count - 1 ? `${i}` : `${i} ${i + 1}`,
    ),
  );
  expect(rows).toHaveLength(count);
  expect(width).toBe(1);
  expect(rows[count - 1]).toEqual({ lane: 0, incoming: true, edges: [] });
});

it("routes a merge to both parents and closes the fork at the base", () => {
  const { rows, width } = graph("m a b", "a root", "b root", "root");
  expect(width).toBe(2);
  expect(rows[0].edges.map(({ to }) => to)).toEqual([0, 1]);
  expect(rows[2].edges).toContainEqual({ from: 1, to: 0, color: 0 });
});

it("assigns separate lanes to every octopus merge parent", () => {
  const { rows } = graph("m a b c d", "a", "b", "c", "d");
  expect(rows.map(({ lane }) => lane)).toEqual([0, 0, 1, 2, 3]);
});

it("connects already active parents in a criss-cross merge", () => {
  const { rows, width } = graph("m a b", "a x y", "b y x", "x r", "y r", "r");
  expect(width).toBe(3);
  expect(
    rows[2].edges.filter(({ from }) => from === 1).map(({ to }) => to),
  ).toEqual([2, 0]);
});
