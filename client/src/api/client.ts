import type { ApiErrorBody, ServiceDetail, ServicesResponse } from "@status/shared";

const TIMEOUT_MS = 8000;

/** Every failure the UI can see, normalised to one shape with a user-facing message. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;

  constructor(message: string, code: string, status: number, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

export const toApiError = (e: unknown): ApiError =>
  e instanceof ApiError ? e : new ApiError("Something unexpected went wrong.", "UNKNOWN", 0);

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  // Our own timeout, combined with the caller's cancel signal: a hung server
  // must not leave the dashboard silently showing old data forever.
  const signals = [AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])];

  let res: Response;
  try {
    res = await fetch(path, { headers: { accept: "application/json" }, signal: AbortSignal.any(signals) });
  } catch (e) {
    if (signal?.aborted) throw e; // the caller cancelled; not an error to show
    if (e instanceof DOMException && e.name === "TimeoutError") {
      throw new ApiError("The status service took too long to respond.", "TIMEOUT", 0);
    }
    throw new ApiError("Couldn't reach the status service. Check your connection.", "NETWORK", 0);
  }

  const headerRequestId = res.headers.get("x-request-id") ?? undefined;
  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const err = (body as ApiErrorBody | null)?.error;
    throw new ApiError(
      err?.message ?? `Request failed with status ${res.status}.`,
      err?.code ?? "HTTP_ERROR",
      res.status,
      err?.requestId ?? headerRequestId,
    );
  }
  return body as T;
}

export const getServices = (signal?: AbortSignal) => request<ServicesResponse>("/api/services", signal);

export const getService = (id: string, signal?: AbortSignal) =>
  request<ServiceDetail>(`/api/services/${encodeURIComponent(id)}`, signal);
