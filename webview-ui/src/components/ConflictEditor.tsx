import { useEffect, useMemo, useState } from "react";
import type { ConflictContents, Mutation } from "../../../src/shared/messages";
import { request } from "../store";
import { Icon } from "./Icon";

interface ConflictBlock {
  id: number;
  current: string[];
  incoming: string[];
  common: string[];
}

// Parses standard Git conflict markers (<<<<<<< HEAD, =======, >>>>>>>)
function parseConflicts(raw: string): {
  hasMarkers: boolean;
  blocks: ConflictBlock[];
  cleanHead: string;
  cleanIncoming: string;
} {
  const lines = raw.split(/\r?\n/);
  const blocks: ConflictBlock[] = [];
  const headLines: string[] = [];
  const incomingLines: string[] = [];

  let inCurrent = false;
  let inIncoming = false;
  let currentAccum: string[] = [];
  let incomingAccum: string[] = [];
  let commonAccum: string[] = [];
  let blockId = 0;
  let foundMarker = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("<<<<<<<")) {
      foundMarker = true;
      inCurrent = true;
      inIncoming = false;
      currentAccum = [];
      incomingAccum = [];
    } else if (line.startsWith("=======") && inCurrent) {
      inCurrent = false;
      inIncoming = true;
    } else if (line.startsWith(">>>>>>>") && inIncoming) {
      inIncoming = false;
      blocks.push({
        id: ++blockId,
        current: [...currentAccum],
        incoming: [...incomingAccum],
        common: [...commonAccum],
      });
      headLines.push(...currentAccum);
      incomingLines.push(...incomingAccum);
      currentAccum = [];
      incomingAccum = [];
      commonAccum = [];
    } else {
      if (inCurrent) {
        currentAccum.push(line);
      } else if (inIncoming) {
        incomingAccum.push(line);
      } else {
        commonAccum.push(line);
        headLines.push(line);
        incomingLines.push(line);
      }
    }
  }

  return {
    hasMarkers: foundMarker,
    blocks,
    cleanHead: headLines.join("\n"),
    cleanIncoming: incomingLines.join("\n"),
  };
}

export function ConflictEditor({
  repo,
  path,
  mutate,
  close,
}: {
  repo: string;
  path: string;
  mutate: (mutation: Mutation) => Promise<boolean>;
  close: () => void;
}) {
  const [file, setFile] = useState<ConflictContents>();
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void request("conflict", { repo, path }).then(
      (result) => {
        if (active) {
          setFile(result);
          setContent(result.content);
        }
      },
      (failure: unknown) => {
        if (active) {
          setError(
            failure instanceof Error ? failure.message : String(failure),
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [repo, path]);

  const parsed = useMemo(() => parseConflicts(file?.content || ""), [file?.content]);

  const takeCurrent = () => {
    if (parsed.hasMarkers) {
      setContent(parsed.cleanHead);
    }
  };

  const takeIncoming = () => {
    if (parsed.hasMarkers) {
      setContent(parsed.cleanIncoming);
    }
  };

  const handleSave = async () => {
    if (!file) return;
    setSaving(true);
    const resolved =
      file.content.includes("\r\n") && !/(?<!\r)\n/.test(file.content)
        ? content.replace(/\r?\n/g, "\r\n")
        : content;

    if (
      await mutate({
        action: "resolve",
        path,
        content: resolved,
        revision: file.revision,
      })
    ) {
      close();
    } else {
      setSaving(false);
    }
  };

  return (
    <div className="app-conflict-modal-overlay">
      <div className="app-conflict-window">
        {/* Modal Window Titlebar */}
        <div className="app-conflict-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icon name="merge" size={16} style={{ color: "var(--gfg-yellow)" }} />
            <div>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>
                Merge Conflict Resolution
              </span>
              <span style={{ fontSize: 11, color: "var(--gfg-text-secondary)", marginLeft: 8 }}>
                {path}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {parsed.hasMarkers && (
              <>
                <button
                  type="button"
                  className="app-btn"
                  onClick={takeCurrent}
                  title="Accept all local changes (Current branch)"
                >
                  <Icon name="check" size={13} />
                  <span>Accept Current</span>
                </button>
                <button
                  type="button"
                  className="app-btn"
                  onClick={takeIncoming}
                  title="Accept all incoming changes"
                >
                  <Icon name="check" size={13} />
                  <span>Accept Incoming</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="app-btn primary"
              disabled={saving}
              onClick={handleSave}
            >
              <Icon name="resolve" size={13} />
              <span>{saving ? "Resolving…" : "Save & Stage Conflict"}</span>
            </button>
            <button
              type="button"
              className="app-btn"
              disabled={saving}
              onClick={close}
            >
              <Icon name="close" size={13} />
              <span>Cancel</span>
            </button>
          </div>
        </div>

        {error && (
          <div style={{ padding: "8px 20px", background: "var(--gfg-red-soft)", color: "var(--gfg-red)" }}>
            {error}
          </div>
        )}

        {/* 2 PANELS: Current vs Incoming Comparison */}
        <div className="app-conflict-panels-grid">
          {/* Panel 1: Current / Local (HEAD) */}
          <div className="app-conflict-panel">
            <div className="app-conflict-panel-header current">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                <Icon name="branch" size={13} />
                <span>Current Changes (Ours / Local)</span>
              </div>
              <button
                type="button"
                className="app-btn"
                onClick={takeCurrent}
              >
                Use Current
              </button>
            </div>
            <div className="app-conflict-panel-body">
              {parsed.hasMarkers ? (
                parsed.cleanHead
              ) : (
                <span style={{ color: "var(--gfg-text-tertiary)" }}>
                  {file?.content || "Loading file content…"}
                </span>
              )}
            </div>
          </div>

          {/* Panel 2: Incoming / Remote */}
          <div className="app-conflict-panel">
            <div className="app-conflict-panel-header incoming">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                <Icon name="remote" size={13} />
                <span>Incoming Changes (Theirs / Remote)</span>
              </div>
              <button
                type="button"
                className="app-btn"
                onClick={takeIncoming}
              >
                Use Incoming
              </button>
            </div>
            <div className="app-conflict-panel-body">
              {parsed.hasMarkers ? (
                parsed.cleanIncoming
              ) : (
                <span style={{ color: "var(--gfg-text-tertiary)" }}>
                  {file?.content || "Loading file content…"}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Result Editor Dock */}
        <div className="app-conflict-result-dock">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--gfg-text-primary)" }}>
              Resolved Output (Editable):
            </span>
            <span style={{ fontSize: 11, color: "var(--gfg-text-tertiary)" }}>
              Make any final edits or adjust combinations directly below before saving.
            </span>
          </div>

          <textarea
            aria-label="Resolved file contents"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
