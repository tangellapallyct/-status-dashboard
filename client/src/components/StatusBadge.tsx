import type { Status } from "@status/shared";

export const STATUS_LABEL: Record<Status, string> = {
  up: "Operational",
  degraded: "Degraded",
  down: "Down",
};

/** Different shapes, not just different colours, so colour-blind users can tell them apart. */
const ICON: Record<Status, string> = { up: "✓", degraded: "!", down: "✕" };

/**
 * Status is always conveyed by colour **and** a text label (WCAG 1.4.1:
 * colour must not be the only way information is shown).
 */
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`badge badge--${status}`}>
      <span className="badge__icon" aria-hidden="true">
        {ICON[status]}
      </span>
      {STATUS_LABEL[status]}
    </span>
  );
}
