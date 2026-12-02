import type { ComponentType } from "react";
import {
  SiDocker,
  SiGit,
  SiGo,
  SiHtml5,
  SiJavascript,
  SiPython,
  SiReact,
  SiRust,
  SiTypescript,
  SiYaml,
} from "react-icons/si";
import {
  VscFile,
  VscFileCode,
  VscFileMedia,
  VscJson,
  VscLock,
  VscMarkdown,
  VscPackage,
  VscSettingsGear,
  VscTerminalBash,
} from "react-icons/vsc";

type IconComponent = ComponentType<{ size?: number; color?: string; "aria-hidden"?: boolean }>;

function getFileIconSpec(filename: string): { IconComponent: IconComponent; color: string } {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const name = filename.split("/").pop()?.toLowerCase() || "";

  if (name === "package.json") return { IconComponent: VscPackage, color: "#cb3837" };
  if (name === "tsconfig.json") return { IconComponent: SiTypescript, color: "#3178c6" };
  if (name === "readme.md" || name === "contributing.md") return { IconComponent: VscMarkdown, color: "#42a5f5" };
  if (name === "license" || name === "license.md") return { IconComponent: VscFile, color: "#ffd60a" };
  if (name.startsWith(".git")) return { IconComponent: SiGit, color: "#f05032" };
  if (name.includes("docker")) return { IconComponent: SiDocker, color: "#2496ed" };
  if (name.includes("eslint") || name.includes("prettier")) return { IconComponent: VscSettingsGear, color: "#9aa5b8" };

  switch (ext) {
    case "ts":
      return { IconComponent: SiTypescript, color: "#3178c6" };
    case "tsx":
    case "jsx":
      return { IconComponent: SiReact, color: "#61dafb" };
    case "js":
    case "mjs":
    case "cjs":
      return { IconComponent: SiJavascript, color: "#f7df1e" };
    case "json":
      return { IconComponent: VscJson, color: "#e5c07b" };
    case "html":
      return { IconComponent: SiHtml5, color: "#e34f26" };
    case "css":
    case "scss":
    case "less":
      return { IconComponent: VscFileCode, color: "#42a5f5" };
    case "md":
    case "markdown":
      return { IconComponent: VscMarkdown, color: "#42a5f5" };
    case "py":
      return { IconComponent: SiPython, color: "#3776ab" };
    case "go":
      return { IconComponent: SiGo, color: "#00add8" };
    case "rs":
      return { IconComponent: SiRust, color: "#dea584" };
    case "java":
    case "kt":
    case "c":
    case "cpp":
    case "h":
    case "hpp":
      return { IconComponent: VscFileCode, color: "#64b5f6" };
    case "sh":
    case "bash":
    case "zsh":
      return { IconComponent: VscTerminalBash, color: "#4ebd3b" };
    case "yml":
    case "yaml":
      return { IconComponent: SiYaml, color: "#cb171e" };
    case "svg":
    case "png":
    case "jpg":
    case "jpeg":
    case "gif":
    case "webp":
      return { IconComponent: VscFileMedia, color: "#ff9f0a" };
    case "lock":
      return { IconComponent: VscLock, color: "#8b949e" };
    default:
      return { IconComponent: VscFile, color: "#8b949e" };
  }
}

export function FileIcon({ filename }: { filename: string }) {
  const { IconComponent, color } = getFileIconSpec(filename);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        marginRight: 4,
      }}
    >
      <IconComponent size={13} color={color} aria-hidden />
    </span>
  );
}
