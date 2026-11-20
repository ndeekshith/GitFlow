import { join } from "node:path";
import { expect, it } from "vitest";
import { collectRepos } from "./discoverRepos.js";

it("includes nested repositories, deduplicates roots, and excludes outside repositories", () => {
  const workspace = join("workspace", "project");
  const nested = join(workspace, "services", "api");
  expect(
    collectRepos(
      [{ path: workspace, name: "project" }],
      [workspace],
      [workspace, nested, join("workspace", "project-other")],
    ),
  ).toEqual([
    { id: workspace, name: "project" },
    { id: nested, name: `project/${join("services", "api")}` },
  ]);
});

it("uses the most specific workspace folder and retains an enclosing repository", () => {
  const parent = join("workspace", "repo");
  const child = join(parent, "folder");
  const nested = join(child, "nested");
  expect(
    collectRepos(
      [{ path: child, name: "folder" }],
      [parent],
      [parent, nested],
    ),
  ).toEqual([
    { id: parent, name: "folder" },
    { id: nested, name: "folder/nested" },
  ]);
  expect(
    collectRepos(
      [
        { path: parent, name: "repo" },
        { path: child, name: "folder" },
      ],
      [null, null],
      [nested],
    ),
  ).toEqual([{ id: nested, name: "folder/nested" }]);
});
