import { fileURLToPath } from "node:url";
import type { LevelWithSilent } from "pino";
import { buildApp } from "./app.ts";
import { createMockServiceStore } from "./data/mockServices.ts";
import { createLogger } from "./middleware/logger.ts";

/** Reads a numeric env var, failing fast at startup rather than misbehaving later. */
function numberFromEnv(name: string, fallback: number, { min = 0, max = Infinity } = {}): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}, got "${raw}"`);
  }
  return value;
}

const config = {
  port: numberFromEnv("PORT", 4000, { min: 1, max: 65535 }),
  host: process.env.HOST ?? "127.0.0.1",
  logLevel: (process.env.LOG_LEVEL ?? "info") as LevelWithSilent,
  tickIntervalMs: numberFromEnv("TICK_INTERVAL_MS", 5000, { min: 100 }),
  failureRate: numberFromEnv("FAILURE_RATE", 0, { max: 1 }),
};

const logger = createLogger(config.logLevel);
const store = createMockServiceStore();
const app = buildApp({
  store,
  logger,
  failureRate: config.failureRate,
  clientDir: fileURLToPath(new URL("../../client/dist/", import.meta.url)),
});

const ticker = setInterval(() => store.tick(), config.tickIntervalMs);

const server = app.listen(config.port, config.host, () => {
  logger.info({ ...config }, `status API listening on http://${config.host}:${config.port}`);
});
server.on("error", (err) => {
  logger.fatal({ err }, "failed to start");
  process.exit(1);
});

// Graceful shutdown: stop the simulator, finish in-flight requests, then exit.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    logger.info({ signal }, "shutting down");
    clearInterval(ticker);
    server.close(() => process.exit(0));
  });
}
