import { useEffect, useState } from "react";
import type { CommitDetails as Details, Mutation } from "../../../src/shared/messages";
import { request } from "../store";
import { GitHubDiffViewer } from "./GitHubDiffViewer";
import { Icon } from "./Icon";

export function CommitDetails({
  repo,
  sha,
  mutate,
}: {
  repo: string;
  sha: string;
  mutate?: (m: Mutation) => Promise<boolean>;
}) {
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState("");
  const [viewTab, setViewTab] = useState<"diff" | "summary">("diff"); // default to GitHub diff!
  const [tagName, setTagName] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);
  const [actionMsg, setActionMsg] = useState("");

  useEffect(() => {
    let active = true;
    setDetails(undefined);
    setError("");
    setActionMsg("");
    void request("details", { repo, sha }).then(
      (result) => {
        if (active) setDetails(result);
      },
      (failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error ? failure.message : String(failure),
          );
      },
    );
    return () => {
      active = false;
    };
  }, [repo, sha]);

  if (error) {
    return (
      <div style={{ padding: "8px", background: "var(--gfg-red-soft)", color: "var(--gfg-red)", borderRadius: 6, fontSize: 11 }}>
        {error}
      </div>
    );
  }

  if (!details) {
    return (
      <div style={{ padding: "20px", textAlign: "center", color: "var(--gfg-text-tertiary)", fontSize: 11 }}>
        Loading commit details and diff…
      </div>
    );
  }

  const handleCheckoutCommit = async () => {
    if (!mutate) return;
    setActionMsg("Checking out commit…");
    const ok = await mutate({ action: "checkoutCommit", sha });
    setActionMsg(ok ? "Checked out detached HEAD" : "Checkout failed");
  };

  const handleRevertCommit = async () => {
    if (!mutate) return;
    if (confirm(`Are you sure you want to revert commit ${sha.slice(0, 7)}?`)) {
      setActionMsg("Reverting commit…");
      const ok = await mutate({ action: "revert", sha });
      setActionMsg(ok ? "Reverted successfully" : "Revert failed");
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mutate || !tagName.trim()) return;
    setActionMsg("Creating tag…");
    const ok = await mutate({ action: "tag", name: tagName.trim(), sha });
    if (ok) {
      setTagName("");
      setShowTagInput(false);
      setActionMsg(`Tagged as ${tagName.trim()}`);
    } else {
      setActionMsg("Tag creation failed");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Action Toolbar for the Commit: Checkout, Revert, Tag */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "8px",
        padding: "6px 10px",
        background: "rgba(255, 255, 255, 0.03)",
        borderRadius: "6px",
        border: "1px solid var(--gfg-border)",
      }}>
        {/* Quick Operations Buttons */}
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <button
            type="button"
            className="app-btn"
            onClick={handleCheckoutCommit}
            title="Checkout this commit into detached HEAD"
          >
            <Icon name="checkout" size={13} />
            <span>Checkout Commit</span>
          </button>

          <button
            type="button"
            className="app-btn"
            onClick={handleRevertCommit}
            title="Create a new commit that reverts this commit"
          >
            <Icon name="discard" size={13} />
            <span>Revert</span>
          </button>

          <button
            type="button"
            className="app-btn"
            onClick={() => setShowTagInput(!showTagInput)}
            title="Add a lightweight or annotated Git tag here"
          >
            <Icon name="tag" size={13} />
            <span>Tag</span>
          </button>
        </div>

        {/* View Toggle: GitHub Diff vs Summary */}
        <div style={{ display: "flex", gap: "4px" }}>
          <button
            type="button"
            className="app-btn"
            style={{
              background: viewTab === "diff" ? "rgba(14, 99, 156, 0.25)" : "transparent",
              color: viewTab === "diff" ? "#6cb6ff" : "var(--gfg-text-secondary)",
              borderColor: viewTab === "diff" ? "rgba(55, 148, 255, 0.45)" : "transparent",
              fontWeight: 600,
            }}
            onClick={() => setViewTab("diff")}
          >
            <Icon name="diff" size={13} />
            <span>Diff View</span>
          </button>
          <button
            type="button"
            className="app-btn"
            style={{
              background: viewTab === "summary" ? "rgba(14, 99, 156, 0.25)" : "transparent",
              color: viewTab === "summary" ? "#6cb6ff" : "var(--gfg-text-secondary)",
              borderColor: viewTab === "summary" ? "rgba(55, 148, 255, 0.45)" : "transparent",
              fontWeight: 600,
            }}
            onClick={() => setViewTab("summary")}
          >
            <Icon name="details" size={13} />
            <span>Summary & Meta</span>
          </button>
        </div>
      </div>

      {/* Action Notification feedback */}
      {actionMsg && (
        <div style={{ fontSize: 11, color: "var(--gfg-teal)", padding: "2px 6px" }}>
          {actionMsg}
        </div>
      )}

      {/* Tag Input Form Drawer */}
      {showTagInput && (
        <form
          onSubmit={handleCreateTag}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px",
            background: "rgba(0, 0, 0, 0.2)",
            borderRadius: "6px",
            border: "1px solid var(--gfg-border)",
          }}
        >
          <input
            placeholder="v1.0.0 or release-tag…"
            value={tagName}
            onChange={(e) => setTagName(e.target.value)}
            style={{
              background: "var(--vscode-input-background, #1e1e1e)",
              border: "1px solid var(--gfg-border)",
              borderRadius: "4px",
              padding: "4px 8px",
              color: "#fff",
              fontSize: "11px",
              outline: "none",
              flex: 1,
            }}
          />
          <button
            type="submit"
            className="app-btn primary"
            disabled={!tagName.trim()}
          >
            <Icon name="check" size={13} />
            <span>Create Tag</span>
          </button>
          <button
            type="button"
            className="app-btn"
            onClick={() => setShowTagInput(false)}
          >
            <Icon name="close" size={13} />
            <span>Cancel</span>
          </button>
        </form>
      )}

      {/* Main View: GitHub Diff or Summary */}
      {viewTab === "diff" ? (
        <GitHubDiffViewer diff={details.diff} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {/* Metadata Card */}
          <div className="app-card">
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--gfg-text-tertiary)", textTransform: "uppercase", marginBottom: 6 }}>
              Commit Information
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: "6px", fontSize: "11.5px" }}>
              <span style={{ color: "var(--gfg-text-tertiary)", fontWeight: 600 }}>Author:</span>
              <span style={{ color: "#fff" }}>{details.author}</span>

              <span style={{ color: "var(--gfg-text-tertiary)", fontWeight: 600 }}>Date:</span>
              <span>{details.date}</span>

              {details.committer && details.committer !== details.author && (
                <>
                  <span style={{ color: "var(--gfg-text-tertiary)", fontWeight: 600 }}>Committer:</span>
                  <span>{details.committer}</span>
                </>
              )}

              <span style={{ color: "var(--gfg-text-tertiary)", fontWeight: 600 }}>Parents:</span>
              <span>
                {details.parents.length ? (
                  details.parents.map((p) => (
                    <code key={p} style={{ marginRight: 6, color: "var(--gfg-teal)" }}>
                      {p.slice(0, 7)}
                    </code>
                  ))
                ) : (
                  <span style={{ color: "var(--gfg-text-tertiary)" }}>None (Root commit)</span>
                )}
              </span>
            </div>
          </div>

          {/* Full commit message card */}
          <div className="app-card">
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--gfg-text-tertiary)", textTransform: "uppercase", marginBottom: 6 }}>
              Commit Message
            </div>
            <pre style={{
              margin: 0,
              fontSize: "12px",
              fontFamily: "inherit",
              lineHeight: 1.5,
              whiteSpace: "pre-wrap",
              color: "#e2e8f0",
            }}>
              {details.message || "(No message)"}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
