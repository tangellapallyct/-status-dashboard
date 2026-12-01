import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Service, ServiceDetail } from "@status/shared";
import { buildApp, type AppOptions } from "../app.ts";
import { createMockServiceStore, type ServiceStore } from "../data/mockServices.ts";
import { createLogger } from "../middleware/logger.ts";

const logger = createLogger("silent");
const makeApp = (opts: Partial<AppOptions> = {}) =>
  buildApp({ store: createMockServiceStore({ random: () => 0.5 }), logger, ...opts });

describe("GET /api/services", () => {
  it("lists every service with a valid status", async () => {
    const res = await request(makeApp()).get("/api/services").expect(200);

    const services: Service[] = res.body.services;
    expect(services.map((s) => s.id)).toEqual(["auth", "payments", "notifications", "search", "ai"]);
    for (const s of services) {
      expect(["up", "degraded", "down"]).toContain(s.status);
      expect(s.uptimePercent).toBeGreaterThanOrEqual(0);
      expect(s.uptimePercent).toBeLessThanOrEqual(100);
    }
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("starts with Search degraded and an open incident", async () => {
    const res = await request(makeApp()).get("/api/services").expect(200);
    const search = res.body.services.find((s: Service) => s.id === "search");
    expect(search.status).toBe("degraded");
    expect(search.activeIncident).toMatchObject({ title: "Elevated search latency", resolvedAt: null });
  });

  it("returns 503 with the standard error body when the data source fails", async () => {
    const res = await request(makeApp({ failureRate: 1 })).get("/api/services").expect(503);
    expect(res.body.error).toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });
});

describe("GET /api/services/:id", () => {
  it("returns a service with its incident history", async () => {
    const res = await request(makeApp()).get("/api/services/payments").expect(200);
    const detail: ServiceDetail = res.body;
    expect(detail.name).toBe("Payments");
    expect(detail.incidents).toHaveLength(1);
    expect(detail.incidents[0]?.state).toBe("resolved");
  });

  it("404s for an unknown service", async () => {
    const res = await request(makeApp()).get("/api/services/billing").expect(404);
    expect(res.body.error.code).toBe("SERVICE_NOT_FOUND");
  });

  it("400s for a malformed id", async () => {
    const res = await request(makeApp()).get("/api/services/NOT_valid!").expect(400);
    expect(res.body.error.code).toBe("INVALID_ID");
  });
});

describe("errors and observability", () => {
  it("returns the standard body for unknown routes", async () => {
    const res = await request(makeApp()).get("/api/nope").expect(404);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
  });

  it("hides internal error details behind a generic 500", async () => {
    const broken: ServiceStore = {
      list: () => {
        throw new Error("db password is hunter2");
      },
      get: () => undefined,
      tick: () => {},
    };
    const res = await request(makeApp({ store: broken })).get("/api/services").expect(500);
    expect(res.body.error).toMatchObject({ code: "INTERNAL", message: "Something went wrong on our side." });
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
  });

  it("echoes a valid incoming x-request-id", async () => {
    const res = await request(makeApp()).get("/health").set("x-request-id", "trace-abc-123").expect(200);
    expect(res.headers["x-request-id"]).toBe("trace-abc-123");
  });

  it("replaces a malformed x-request-id with a generated UUID", async () => {
    const res = await request(makeApp()).get("/health").set("x-request-id", `bad id with spaces ${"x".repeat(200)}`).expect(200);
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("mock service simulation", () => {
  it("opens an incident when a service degrades and resolves it on recovery", () => {
    // 0.01 is below up→degraded (0.025) and below degraded→up (0.15).
    const store = createMockServiceStore({ random: () => 0.01 });

    store.tick();
    const auth = store.get("auth")!;
    expect(auth.status).toBe("degraded");
    expect(auth.activeIncident).toMatchObject({ state: "investigating", severity: "minor" });

    store.tick();
    const recovered = store.get("auth")!;
    expect(recovered.status).toBe("up");
    expect(recovered.activeIncident).toBeNull();
    expect(recovered.incidents[0]?.resolvedAt).not.toBeNull();
  });

  it("reports no latency while a service is down", () => {
    // 0.001 is below up→down (0.005).
    const store = createMockServiceStore({ random: () => 0.001 });
    store.tick();
    const auth = store.get("auth")!;
    expect(auth.status).toBe("down");
    expect(auth.latencyMs).toBeNull();
    expect(auth.activeIncident?.severity).toBe("major");
  });
});
