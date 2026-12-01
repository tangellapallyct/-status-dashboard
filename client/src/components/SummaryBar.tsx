import { useEffect, useState } from "react";
import type { Service, Status } from "@status/shared";
import { timeAgo } from "../format.ts";

interface Props {
  services: Service[];
  lastUpdated: number | null;
  refreshing: boolean;
  onRefresh: () => void;
}

/** The worst status wins: one outage makes the whole picture an outage. */
export function overallStatus(services: Service[]): Status {
  if (services.some((s) => s.status === "down")) return "down";
  if (services.some((s) => s.status === "degraded")) return "degraded";
  return "up";
}

const HEADLINE: Record<Status, string> = {
  up: "All systems operational",
  degraded: "Some services are degraded",
  down: "Service outage in progress",
};

export function SummaryBar({ services, lastUpdated, refreshing, onRefresh }: Props) {
  const overall = overallStatus(services);
  const operational = services.filter((s) => s.status === "up").length;

  // Re-render every few seconds so "Updated 20 seconds ago" stays honest.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <section className={`summary summary--${overall}`} aria-labelledby="summary-heading">
      <div>
        {/* Live region: screen-reader users hear when the overall status changes. */}
        <div aria-live="polite" aria-atomic="true">
          <h2 id="summary-heading" className="summary__headline">
            {HEADLINE[overall]}
          </h2>
          <p className="summary__count">
            {operational} of {services.length} services operational
          </p>
        </div>
        {lastUpdated && (
          <p className="summary__updated">
            Updated <time dateTime={new Date(lastUpdated).toISOString()}>{timeAgo(lastUpdated, now)}</time>
          </p>
        )}
      </div>
      <button type="button" className="button" onClick={onRefresh} disabled={refreshing}>
        {refreshing ? "Refreshing…" : "Refresh"}
      </button>
    </section>
  );
}
