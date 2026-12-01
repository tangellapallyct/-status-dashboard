import type { Incident, Service, ServiceDetail, Status } from "@status/shared";

/**
 * Mocked service health. Statuses drift over time on each `tick()` so the
 * dashboard behaves like a live one. Randomness and the clock are injected,
 * so tests can make the simulation deterministic.
 *
 * Routes depend only on the `ServiceStore` interface. Replacing this file with
 * real health checks (or a Prometheus / Statuspage client) doesn't touch HTTP code.
 */
export interface ServiceStore {
  list(): Service[];
  get(id: string): ServiceDetail | undefined;
  tick(): void;
}

interface Options {
  random?: () => number;
  now?: () => Date;
}

interface ServiceDefinition {
  id: string;
  name: string;
  description: string;
  baseLatencyMs: number;
}

interface ServiceState {
  def: ServiceDefinition;
  status: Status;
  latencyMs: number | null;
  /** Rolling window of health-check results, true = healthy. */
  checks: boolean[];
  /** Newest first. */
  incidents: Incident[];
  lastCheckedAt: Date;
}

const CHECK_WINDOW = 1000;
const MAX_INCIDENTS = 10;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const DEFINITIONS: ServiceDefinition[] = [
  { id: "auth", name: "Authentication", description: "Sign-in, SSO and session tokens", baseLatencyMs: 45 },
  { id: "payments", name: "Payments", description: "Card processing and payouts", baseLatencyMs: 120 },
  { id: "notifications", name: "Notifications", description: "Email, SMS and push delivery", baseLatencyMs: 80 },
  { id: "search", name: "Search", description: "Product and document search", baseLatencyMs: 60 },
  { id: "ai", name: "AI", description: "Assistant and recommendation models", baseLatencyMs: 650 },
];

/** Failed checks in the initial window, so uptime numbers look realistic from the start. */
const INITIAL_FAILURES: Record<string, number> = { auth: 0, payments: 1, notifications: 3, search: 6, ai: 12 };

/**
 * Per-tick transition probabilities. Small numbers keep the dashboard mostly
 * green with an occasional, self-healing blip.
 */
function nextStatus(current: Status, r: number): Status {
  switch (current) {
    case "up":
      return r < 0.005 ? "down" : r < 0.025 ? "degraded" : "up";
    case "degraded":
      return r < 0.15 ? "up" : r < 0.18 ? "down" : "degraded";
    case "down":
      return r < 0.25 ? "degraded" : "down";
  }
}

export function createMockServiceStore({ random = Math.random, now = () => new Date() }: Options = {}): ServiceStore {
  let incidentSeq = 0;
  const newIncidentId = () => `inc-${++incidentSeq}`;

  const latencyFor = (def: ServiceDefinition, status: Status): number | null => {
    if (status === "down") return null;
    const factor = status === "degraded" ? 2.5 + random() : 0.8 + random() * 0.4;
    return Math.round(def.baseLatencyMs * factor);
  };

  const start = now();
  const states = new Map<string, ServiceState>(
    DEFINITIONS.map((def) => {
      const failures = INITIAL_FAILURES[def.id] ?? 0;
      const checks = new Array<boolean>(CHECK_WINDOW).fill(true);
      const spacing = failures ? Math.floor(CHECK_WINDOW / failures) : 0;
      // Offset by half a gap so the first failure isn't the oldest check (which drops out on the first tick).
      for (let k = 0; k < failures; k++) checks[k * spacing + Math.floor(spacing / 2)] = false;
      return [def.id, { def, status: "up", latencyMs: latencyFor(def, "up"), checks, incidents: [], lastCheckedAt: start }];
    }),
  );

  // A believable starting picture: one live incident and some resolved history.
  const at = (msAgo: number) => new Date(start.getTime() - msAgo).toISOString();
  const seedIncident = (serviceId: string, title: string, startedMsAgo: number, resolvedMsAgo: number | null) => {
    const s = states.get(serviceId)!;
    const open = resolvedMsAgo === null;
    s.incidents.unshift({
      id: newIncidentId(),
      serviceId,
      title,
      severity: "minor",
      state: open ? "investigating" : "resolved",
      startedAt: at(startedMsAgo),
      resolvedAt: open ? null : at(resolvedMsAgo),
    });
    if (open) {
      s.status = "degraded";
      s.latencyMs = latencyFor(s.def, "degraded");
    }
  };
  seedIncident("payments", "Delayed payouts for some merchants", 6 * DAY, 6 * DAY - 40 * MINUTE);
  seedIncident("ai", "Timeouts on some assistant requests", 2 * DAY, 2 * DAY - 25 * MINUTE);
  seedIncident("search", "Elevated search latency", 25 * MINUTE, null);

  const toService = (s: ServiceState): Service => {
    const healthy = s.checks.filter(Boolean).length;
    const active = s.incidents.find((i) => i.resolvedAt === null) ?? null;
    return {
      id: s.def.id,
      name: s.def.name,
      description: s.def.description,
      status: s.status,
      latencyMs: s.latencyMs,
      uptimePercent: Math.round((healthy / s.checks.length) * 10_000) / 100,
      lastCheckedAt: s.lastCheckedAt.toISOString(),
      activeIncident: active && { ...active },
    };
  };

  function applyTransition(s: ServiceState, next: Status, timestamp: string) {
    const active = s.incidents.find((i) => i.resolvedAt === null);

    if (next === "up") {
      if (active) Object.assign(active, { state: "resolved", resolvedAt: timestamp });
    } else if (!active) {
      s.incidents.unshift({
        id: newIncidentId(),
        serviceId: s.def.id,
        title: next === "down" ? `${s.def.name} unavailable` : `Degraded performance in ${s.def.name}`,
        severity: next === "down" ? "major" : "minor",
        state: "investigating",
        startedAt: timestamp,
        resolvedAt: null,
      });
      s.incidents.length = Math.min(s.incidents.length, MAX_INCIDENTS);
    } else {
      // Escalating or recovering within the same incident.
      active.severity = next === "down" ? "major" : active.severity;
      active.state = next === "degraded" && s.status === "down" ? "monitoring" : active.state;
    }
    s.status = next;
  }

  return {
    list: () => [...states.values()].map(toService),

    get(id) {
      const s = states.get(id);
      return s && { ...toService(s), incidents: s.incidents.map((i) => ({ ...i })) };
    },

    tick() {
      const t = now();
      for (const s of states.values()) {
        const next = nextStatus(s.status, random());
        if (next !== s.status) applyTransition(s, next, t.toISOString());
        s.latencyMs = latencyFor(s.def, s.status);
        s.checks.push(s.status !== "down");
        if (s.checks.length > CHECK_WINDOW) s.checks.shift();
        s.lastCheckedAt = t;
      }
    },
  };
}
