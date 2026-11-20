import { useEffect, useState } from "react";
import type { CommitDetails as Details } from "../../../src/shared/messages";
import { request } from "../store";

export function CommitDetails({ repo, sha }: { repo: string; sha: string }) {
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setDetails(undefined);
    setError("");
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
  if (error) return <p role="alert">{error}</p>;
  if (!details) return <p>Loading commit details…</p>;
  return (
    <div className="commitDetails">
      <p>
        <strong>Author:</strong> {details.author}
      </p>
      <p>
        <strong>Author date:</strong> {details.date}
      </p>
      <p>
        <strong>Committer:</strong> {details.committer}
      </p>
      <p>
        <strong>Commit date:</strong> {details.commitDate}
      </p>
      <p>
        <strong>Parents:</strong> {details.parents.join(", ") || "None"}
      </p>
      <h3>Message</h3>
      <pre>{details.message}</pre>
      <h3>Changed files and diff</h3>
      <pre>{details.diff || "No changes."}</pre>
    </div>
  );
}
