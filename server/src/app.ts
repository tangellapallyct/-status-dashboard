import { existsSync } from "node:fs";
import express from "express";
import type { Logger } from "pino";
import type { ServiceStore } from "./data/mockServices.ts";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.ts";
import { httpLogger } from "./middleware/logger.ts";
import { requestId } from "./middleware/requestId.ts";
import { servicesRouter } from "./routes/services.ts";

export interface AppOptions {
  store: ServiceStore;
  logger: Logger;
  failureRate?: number;
  random?: () => number;
  /** Built client (client/dist). Served when present, so production is one process. */
  clientDir?: string;
}

/** Builds the app without starting it, so tests can drive it in-process. */
export function buildApp({ store, logger, failureRate, random, clientDir }: AppOptions) {
  const app = express();
  app.disable("x-powered-by");

  // Order matters: the ID must exist before the logger and error handler need it.
  app.use(requestId());
  app.use(httpLogger(logger));

  app.use(servicesRouter({ store, failureRate, random }));

  if (clientDir && existsSync(clientDir)) {
    app.use(express.static(clientDir));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
