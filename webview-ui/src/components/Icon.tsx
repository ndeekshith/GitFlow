import type { CSSProperties } from "react";
import { GoGitBranch, GoGitCommit, GoTag } from "react-icons/go";
import {
  VscAdd,
  VscArrowRight,
  VscCheck,
  VscChevronDown,
  VscChevronRight,
  VscClose,
  VscCloud,
  VscDiff,
  VscDiscard,
  VscEdit,
  VscFileCode,
  VscGitMerge,
  VscGitStash,
  VscGitStashPop,
  VscGoToFile,
  VscHistory,
  VscOpenPreview,
  VscRemove,
  VscRepo,
  VscRepoPull,
  VscRepoPush,
  VscSearch,
  VscSourceControl,
  VscSync,
  VscTerminal,
  VscTrash,
  VscWarning,
} from "react-icons/vsc";

const ICONS = {
  git: VscSourceControl,
  refresh: VscSync,
  sync: VscSync,
  terminal: VscTerminal,
  pull: VscRepoPull,
  push: VscRepoPush,
  stash: VscGitStash,
  stashPop: VscGitStashPop,
  branch: GoGitBranch,
  remote: VscCloud,
  merge: VscGitMerge,
  history: VscHistory,
  details: VscFileCode,
  checkout: VscArrowRight,
  delete: VscTrash,
  resolve: VscCheck,
  stage: VscAdd,
  unstage: VscRemove,
  commit: GoGitCommit,
  repo: VscRepo,
  search: VscSearch,
  chevronDown: VscChevronDown,
  chevronRight: VscChevronRight,
  plus: VscAdd,
  minus: VscRemove,
  discard: VscDiscard,
  preview: VscOpenPreview,
  openFile: VscGoToFile,
  diff: VscDiff,
  tag: GoTag,
  close: VscClose,
  check: VscCheck,
  edit: VscEdit,
  warning: VscWarning,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 14,
  style,
}: {
  name: IconName;
  size?: number;
  style?: CSSProperties;
}) {
  const Component = ICONS[name];
  return (
    <Component
      size={size}
      aria-hidden="true"
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
        ...style,
      }}
    />
  );
}
