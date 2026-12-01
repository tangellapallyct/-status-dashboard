import type { ApiError } from "../api/client.ts";
import { timeAgo } from "../format.ts";

interface Props {
  error: ApiError;
  onRetry: () => void;
  retrying: boolean;
  /**
   * When we still have older data on screen, this is when it was loaded. The
   * message then becomes a warning ("showing data from 2 minutes ago"), not a
   * full-page error.
   */
  staleSince?: number | null;
}

export function ErrorState({ error, onRetry, retrying, staleSince }: Props) {
  const stale = staleSince != null;

  return (
    <div className={stale ? "notice notice--warning" : "notice notice--error"} role="alert">
      <div>
        <p className="notice__title">
          {stale
            ? `Couldn't refresh. Showing data from ${timeAgo(staleSince)}.`
            : "Couldn't load service status."}
        </p>
        <p className="small">{error.message}</p>
        {error.requestId && (
          <p className="small muted">
            Request ID: <code>{error.requestId}</code>
          </p>
        )}
      </div>
      <button type="button" className="button" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying…" : "Try again"}
      </button>
    </div>
  );
}
