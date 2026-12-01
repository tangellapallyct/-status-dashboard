import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiErrorBody } from "@status/shared";
import { getRequestId } from "./requestId.ts";

/** An expected error with a stable machine-readable code. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, "ROUTE_NOT_FOUND", `No route for ${req.method} ${req.path}`));
};

/**
 * Turns every error into the same JSON shape (see ApiErrorBody). Expected
 * errors keep their message; anything else is logged in full and reported to
 * the client as a generic 500, so internals never leak.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = getRequestId(res);
  let body: ApiErrorBody;

  if (err instanceof HttpError) {
    res.status(err.status);
    body = { error: { code: err.code, message: err.message, requestId } };
  } else {
    req.log.error({ err }, "unhandled error");
    res.status(500);
    body = { error: { code: "INTERNAL", message: "Something went wrong on our side.", requestId } };
  }

  res.json(body);
};
