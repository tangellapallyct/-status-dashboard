/**
 * The API contract, shared by server and client so the two can't drift apart.
 * Type-only on purpose: both sides use `import type`, so this package never
 * needs a build step.
 */

export type Status = "up" | "degraded" | "down";

export type IncidentSeverity = "minor" | "major";
export type IncidentState = "investigating" | "monitoring" | "resolved";

export interface Incident {
  id: string;
  serviceId: string;
  title: string;
  severity: IncidentSeverity;
  state: IncidentState;
  /** ISO 8601 timestamps */
  startedAt: string;
  resolvedAt: string | null;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  status: Status;
  /** Latest response time; null while the service is down. */
  latencyMs: number | null;
  /** Share of recent health checks that succeeded, 0–100. */
  uptimePercent: number;
  lastCheckedAt: string;
  /** The open incident, if any. */
  activeIncident: Incident | null;
}

/** GET /api/services/:id: a service plus its recent incident history (newest first). */
export interface ServiceDetail extends Service {
  incidents: Incident[];
}

/** GET /api/services */
export interface ServicesResponse {
  services: Service[];
  generatedAt: string;
}

/** Every error response has this shape. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
  };
}
