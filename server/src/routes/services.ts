import { Router } from "express";
import type { ServiceDetail, ServicesResponse } from "@status/shared";
import type { ServiceStore } from "../data/mockServices.ts";
import { HttpError } from "../middleware/errorHandler.ts";

interface Options {
  store: ServiceStore;
  /** 0–1. Fails that share of /api/services calls, to exercise the UI's error handling. */
  failureRate?: number;
  random?: () => number;
}

const SERVICE_ID = /^[a-z0-9-]{1,40}$/;

export function servicesRouter({ store, failureRate = 0, random = Math.random }: Options): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  router.get("/api/services", (_req, res) => {
    if (failureRate > 0 && random() < failureRate) {
      throw new HttpError(503, "UPSTREAM_UNAVAILABLE", "Status data is temporarily unavailable.");
    }
    const body: ServicesResponse = { services: store.list(), generatedAt: new Date().toISOString() };
    // Status data should never be served from a cache.
    res.set("cache-control", "no-store").json(body);
  });

  router.get("/api/services/:id", (req, res) => {
    const { id } = req.params;
    if (!SERVICE_ID.test(id)) {
      throw new HttpError(400, "INVALID_ID", "Service IDs contain only lowercase letters, numbers and dashes.");
    }
    const service: ServiceDetail | undefined = store.get(id);
    if (!service) throw new HttpError(404, "SERVICE_NOT_FOUND", `No service with id "${id}".`);
    res.set("cache-control", "no-store").json(service);
  });

  return router;
}
