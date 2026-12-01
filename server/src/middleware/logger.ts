import { pino, type Logger, type LevelWithSilent } from "pino";
import { pinoHttp } from "pino-http";
import { REQUEST_ID_HEADER } from "./requestId.ts";

export function createLogger(level: LevelWithSilent = "info"): Logger {
  return pino({ level, base: { service: "status-dashboard" } });
}

/**
 * Structured access log: one JSON line per request with method, URL, status,
 * duration and request ID. Level follows the outcome, so 5xx stands out.
 */
export function httpLogger(logger: Logger) {
  return pinoHttp({
    logger,
    // Reuse the ID the requestId middleware already set, so logs and responses agree.
    genReqId: (_req, res) => String(res.getHeader(REQUEST_ID_HEADER)),
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
    // Health checks from load balancers would drown out real traffic.
    autoLogging: { ignore: (req) => req.url === "/health" },
    serializers: {
      req: (req) => ({ method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  });
}
