import { useRef, useState } from "react";
import type { Incident, Service } from "@status/shared";
import { ApiError, getService, toApiError } from "../api/client.ts";
import { duration, formatDateTime, timeAgo } from "../format.ts";
import { StatusBadge } from "./StatusBadge.tsx";

export function ServiceCard({ service }: { service: Service }) {
  const headingId = `service-${service.id}`;
  const historyId = `${headingId}-history`;
  const { activeIncident } = service;

  return (
    <article className={`card card--${service.status}`} aria-labelledby={headingId}>
      <header className="card__header">
        <h3 id={headingId}>{service.name}</h3>
        <StatusBadge status={service.status} />
      </header>
      <p className="muted">{service.description}</p>

      <dl className="metrics">
        <div>
          <dt>Response time</dt>
          <dd>{service.latencyMs === null ? <span aria-label="Not available">—</span> : `${service.latencyMs} ms`}</dd>
        </div>
        <div>
          <dt>Uptime</dt>
          <dd>{service.uptimePercent.toFixed(2)}%</dd>
        </div>
      </dl>

      {activeIncident && (
        <div className={`incident incident--${activeIncident.severity}`}>
          <p className="incident__title">{activeIncident.title}</p>
          <p className="muted small">
            {capitalise(activeIncident.state)} · started {timeAgo(activeIncident.startedAt)}
          </p>
        </div>
      )}

      <IncidentHistory serviceId={service.id} historyId={historyId} />
    </article>
  );
}

/** Loaded on demand from GET /api/services/:id, only when someone asks for it. */
function IncidentHistory({ serviceId, historyId }: { serviceId: string; historyId: string }) {
  const [open, setOpen] = useState(false);
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  async function load() {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setError(null);
    try {
      const detail = await getService(serviceId, controller.signal);
      setIncidents(detail.incidents);
    } catch (e) {
      if (!controller.signal.aborted) setError(toApiError(e));
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void load();
    else inFlight.current?.abort();
  }

  return (
    <div className="history">
      <button type="button" className="link-button" aria-expanded={open} aria-controls={historyId} onClick={toggle}>
        {open ? "Hide" : "Show"} incident history
      </button>

      {open && (
        <div id={historyId} className="history__body">
          {error ? (
            <p className="error small" role="alert">
              {error.message}{" "}
              <button type="button" className="link-button" onClick={() => void load()}>
                Try again
              </button>
            </p>
          ) : incidents === null ? (
            <p className="muted small" role="status">
              Loading history…
            </p>
          ) : incidents.length === 0 ? (
            <p className="muted small">No incidents recorded.</p>
          ) : (
            <ol className="history__list">
              {incidents.map((i) => (
                <li key={i.id}>
                  <span className="history__title">{i.title}</span>
                  <span className="muted small">
                    {formatDateTime(i.startedAt)} ·{" "}
                    {i.resolvedAt ? `resolved after ${duration(i.startedAt, i.resolvedAt)}` : "ongoing"}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
