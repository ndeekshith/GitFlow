import { useEffect, useState } from "react";
import type { ConflictContents, Mutation } from "../../../src/shared/messages";
import { request } from "../store";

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
        if (active)
          setError(
            failure instanceof Error ? failure.message : String(failure),
          );
      },
    );
    return () => {
      active = false;
    };
  }, [repo, path]);
  return (
    <section className="conflictEditor">
      <h3>Resolve: {path}</h3>
      <p>
        Edit the complete file, remove conflict markers, then save and stage.
      </p>
      {error && <p role="alert">{error}</p>}
      {file && (
        <>
          <textarea
            aria-label={`Resolve ${path}`}
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
          <button
            disabled={saving}
            onClick={async () => {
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
              )
                close();
              else setSaving(false);
            }}
          >
            Save and stage
          </button>
        </>
      )}
      <button disabled={saving} onClick={close}>
        Close
      </button>
    </section>
  );
}
