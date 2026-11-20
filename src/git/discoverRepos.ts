import { isAbsolute, normalize, relative, sep } from "node:path";
import type { Repo } from "../shared/messages.js";

interface Folder {
  path: string;
  name: string;
}

export function collectRepos(
  folders: Folder[],
  workspaceRoots: (string | null)[],
  discoveredRoots: string[],
): Repo[] {
  const repos = new Map<string, Repo>();
  const key = (path: string) => {
    const normalized = normalize(path);
    return process.platform === "win32" ? normalized.toLowerCase() : normalized;
  };
  const add = (id: string, name: string) => {
    if (!repos.has(key(id))) repos.set(key(id), { id, name });
  };

  folders.forEach((folder, index) => {
    const root = workspaceRoots[index];
    if (root) add(root, folder.name);
  });
  for (const root of discoveredRoots) {
    const matches = folders
      .map((folder) => ({ folder, path: relative(folder.path, root) }))
      .filter(
        ({ path }) =>
          path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path),
      )
      .sort((a, b) => b.folder.path.length - a.folder.path.length);
    const match = matches[0];
    if (match)
      add(
        root,
        match.path ? `${match.folder.name}/${match.path}` : match.folder.name,
      );
  }
  return [...repos.values()];
}
