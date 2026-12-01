import { randomUUID } from "node:crypto";
import type { RequestHandler, Response } from "express";

export const REQUEST_ID_HEADER = "x-request-id";

/** Accept a caller's ID only if it looks sane, so it can't inject junk into logs. */
const VALID_ID = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Gives every request an ID: the caller's (from a load balancer or another
 * service) if provided, otherwise a fresh UUID. It is echoed in the response
 * header, attached to every log line and included in error bodies, so one ID
 * traces a request end to end.
 */
export function requestId(): RequestHandler {
  return (req, res, next) => {
    const incoming = req.header(REQUEST_ID_HEADER);
    const id = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
    res.locals.requestId = id;
    res.setHeader(REQUEST_ID_HEADER, id);
    next();
  };
}

export const getRequestId = (res: Response): string => res.locals.requestId as string;
