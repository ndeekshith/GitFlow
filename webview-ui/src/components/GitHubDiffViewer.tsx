import { useMemo } from "react";
import { FileIcon } from "./FileIcon";

interface DiffLine {
  type: "add" | "delete" | "context" | "hunk" | "header";
  text: string;
  oldNum?: number;
  newNum?: number;
}

interface DiffFile {
  fromPath: string;
  toPath: string;
  lines: DiffLine[];
  additions: number;
  deletions: number;
}

export function parseGitDiff(rawDiff: string): DiffFile[] {
  if (!rawDiff.trim()) return [];

  const rawLines = rawDiff.split(/\r?\n/);
  const files: DiffFile[] = [];
  let currentFile: DiffFile | null = null;
  let oldLineCounter = 0;
  let newLineCounter = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];

    if (line.startsWith("diff --git ")) {
      if (currentFile) {
        files.push(currentFile);
      }
      const parts = line.split(" ");
      const aPath = parts[2]?.replace(/^a\//, "") || "";
      const bPath = parts[3]?.replace(/^b\//, "") || "";
      currentFile = {
        fromPath: aPath,
        toPath: bPath,
        lines: [],
        additions: 0,
        deletions: 0,
      };
      continue;
    }

    if (!currentFile) {
      // General git commit stat lines or metadata before diff --git
      continue;
    }

    if (line.startsWith("@@ ")) {
      // Hunk header, e.g., @@ -1,4 +1,6 @@
      const match = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (match) {
        oldLineCounter = parseInt(match[1], 10);
        newLineCounter = parseInt(match[2], 10);
      }
      currentFile.lines.push({
        type: "hunk",
        text: line,
      });
    } else if (line.startsWith("+") && !line.startsWith("+++")) {
      currentFile.additions++;
      currentFile.lines.push({
        type: "add",
        text: line.slice(1),
        newNum: newLineCounter++,
      });
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      currentFile.deletions++;
      currentFile.lines.push({
        type: "delete",
        text: line.slice(1),
        oldNum: oldLineCounter++,
      });
    } else if (line.startsWith(" ") || line === "") {
      if (currentFile.lines.length > 0 && currentFile.lines.some((l) => l.type === "hunk")) {
        currentFile.lines.push({
          type: "context",
          text: line.startsWith(" ") ? line.slice(1) : line,
          oldNum: oldLineCounter++,
          newNum: newLineCounter++,
        });
      }
    } else if (
      line.startsWith("index ") ||
      line.startsWith("--- ") ||
      line.startsWith("+++ ") ||
      line.startsWith("new file mode") ||
      line.startsWith("deleted file mode") ||
      line.startsWith("similarity index")
    ) {
      currentFile.lines.push({
        type: "header",
        text: line,
      });
    }
  }

  if (currentFile) {
    files.push(currentFile);
  }

  return files;
}

export function GitHubDiffViewer({ diff }: { diff: string }) {
  const files = useMemo(() => parseGitDiff(diff), [diff]);

  if (!files.length) {
    return (
      <div style={{
        padding: "16px",
        background: "rgba(0, 0, 0, 0.2)",
        borderRadius: "8px",
        color: "var(--apple-text-tertiary)",
        fontFamily: "var(--vscode-editor-font-family, monospace)",
        fontSize: "12px",
      }}>
        {diff.trim() ? <pre style={{ margin: 0 }}>{diff}</pre> : "No changes in this commit."}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {files.map((file, fileIdx) => (
        <div
          key={fileIdx}
          style={{
            border: "1px solid var(--apple-border)",
            borderRadius: "8px",
            overflow: "hidden",
            background: "#0d1117", // GitHub Dark background
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.3)",
          }}
        >
          {/* GitHub Style File Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 12px",
              background: "#161b22",
              borderBottom: "1px solid var(--apple-border)",
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#e6edf3" }}>
              <FileIcon filename={file.toPath || file.fromPath} />
              <span>{file.toPath || file.fromPath}</span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", fontWeight: 700 }}>
              {file.additions > 0 && (
                <span style={{ color: "#3fb950" }}>+{file.additions}</span>
              )}
              {file.deletions > 0 && (
                <span style={{ color: "#f85149" }}>-{file.deletions}</span>
              )}
            </div>
          </div>

          {/* GitHub Style Diff Table */}
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontFamily: "ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, monospace",
                fontSize: "11.5px",
                lineHeight: "1.45",
              }}
            >
              <tbody>
                {file.lines.map((line, lineIdx) => {
                  if (line.type === "header") {
                    return null; // Skip raw git headers for clean GitHub look
                  }

                  if (line.type === "hunk") {
                    return (
                      <tr key={lineIdx} style={{ background: "rgba(56, 139, 253, 0.15)", color: "#7d8590" }}>
                        <td
                          colSpan={3}
                          style={{
                            padding: "4px 12px",
                            fontSize: "11px",
                            fontStyle: "italic",
                          }}
                        >
                          {line.text}
                        </td>
                      </tr>
                    );
                  }

                  const isAdd = line.type === "add";
                  const isDel = line.type === "delete";

                  const rowBg = isAdd
                    ? "rgba(46, 160, 67, 0.15)"
                    : isDel
                    ? "rgba(248, 81, 73, 0.15)"
                    : "transparent";

                  const sign = isAdd ? "+" : isDel ? "-" : " ";
                  const signColor = isAdd ? "#3fb950" : isDel ? "#f85149" : "#7d8590";

                  return (
                    <tr key={lineIdx} style={{ background: rowBg }}>
                      {/* Old Line Number */}
                      <td
                        style={{
                          width: "36px",
                          minWidth: "36px",
                          textAlign: "right",
                          paddingRight: "8px",
                          userSelect: "none",
                          color: "#6e7681",
                          borderRight: "1px solid rgba(255, 255, 255, 0.05)",
                          verticalAlign: "top",
                        }}
                      >
                        {line.oldNum ?? ""}
                      </td>

                      {/* New Line Number */}
                      <td
                        style={{
                          width: "36px",
                          minWidth: "36px",
                          textAlign: "right",
                          paddingRight: "8px",
                          userSelect: "none",
                          color: "#6e7681",
                          borderRight: "1px solid rgba(255, 255, 255, 0.05)",
                          verticalAlign: "top",
                        }}
                      >
                        {line.newNum ?? ""}
                      </td>

                      {/* Diff Line Content */}
                      <td
                        style={{
                          paddingLeft: "10px",
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-all",
                          color: isAdd ? "#aff5b4" : isDel ? "#ffdcd7" : "#e6edf3",
                        }}
                      >
                        <span style={{ color: signColor, marginRight: "6px", userSelect: "none", fontWeight: 700 }}>
                          {sign}
                        </span>
                        {line.text}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
