import React from "react";

export function getFileIcon(filename: string): { icon: string; color: string } {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const name = filename.split("/").pop()?.toLowerCase() || "";

  // Special full filenames
  if (name === "package.json") return { icon: "📦", color: "#cb3837" };
  if (name === "tsconfig.json") return { icon: "🔷", color: "#3178c6" };
  if (name === "readme.md") return { icon: "📖", color: "#0a84ff" };
  if (name === "license" || name === "license.md") return { icon: "⚖️", color: "#ffd60a" };
  if (name === "contributing.md") return { icon: "🤝", color: "#30d158" };
  if (name.startsWith(".git")) return { icon: "🌿", color: "#f05032" };
  if (name.includes("docker")) return { icon: "🐳", color: "#2496ed" };
  if (name.includes("eslint") || name.includes("prettier")) return { icon: "⚙️", color: "#a1a1a6" };

  // Extensions
  switch (ext) {
    case "ts":
      return { icon: "🔷", color: "#3178c6" };
    case "tsx":
      return { icon: "⚛️", color: "#61dafb" };
    case "js":
    case "mjs":
    case "cjs":
      return { icon: "🟨", color: "#f7df1e" };
    case "jsx":
      return { icon: "⚛️", color: "#61dafb" };
    case "json":
      return { icon: "🏷️", color: "#ffd60a" };
    case "html":
      return { icon: "🌐", color: "#e34f26" };
    case "css":
    case "scss":
    case "less":
      return { icon: "🎨", color: "#42a5f5" };
    case "md":
    case "markdown":
      return { icon: "📝", color: "#a1a1a6" };
    case "py":
      return { icon: "🐍", color: "#3776ab" };
    case "go":
      return { icon: "🐹", color: "#00add8" };
    case "rs":
      return { icon: "🦀", color: "#dea584" };
    case "java":
    case "kt":
      return { icon: "☕", color: "#f89820" };
    case "c":
    case "cpp":
    case "h":
    case "hpp":
      return { icon: "⚡", color: "#00599c" };
    case "sh":
    case "bash":
    case "zsh":
      return { icon: "💻", color: "#4ebd3b" };
    case "yml":
    case "yaml":
      return { icon: "📋", color: "#cb171e" };
    case "svg":
    case "png":
    case "jpg":
    case "jpeg":
    case "gif":
    case "webp":
      return { icon: "🖼️", color: "#ff9f0a" };
    case "lock":
      return { icon: "🔒", color: "#6e6e73" };
    default:
      return { icon: "📄", color: "#a1a1a6" };
  }
}

export function FileIcon({ filename }: { filename: string }) {
  const { icon } = getFileIcon(filename);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "12px",
        marginRight: "4px",
        userSelect: "none",
        flexShrink: 0,
      }}
    >
      {icon}
    </span>
  );
}
