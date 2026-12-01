import { useCallback, useEffect, useRef, useState } from "react";
import type { ServicesResponse } from "@status/shared";
import { ApiError, getServices, toApiError } from "../api/client.ts";

export const REFRESH_INTERVAL_MS = 30_000;

interface State {
  data: ServicesResponse | null;
  error: ApiError | null;
  /** When data last loaded successfully (ms since epoch). */
  lastUpdated: number | null;
  loading: boolean;
}

/**
 * Loads service status and refreshes it every 30 seconds.
 *
 * - On a failed refresh it **keeps the last good data** and reports the error
 *   alongside it. A status page that goes blank, or quietly shows old data as
 *   if it were current, is worse than one that says "this is 2 minutes old".
 * - Pauses while the tab is hidden and refreshes as soon as it is visible again.
 * - Cancels a request that's still in flight before starting a new one, so
 *   responses can never arrive out of order.
 */
export function useServices(intervalMs = REFRESH_INTERVAL_MS) {
  const [state, setState] = useState<State>({ data: null, error: null, lastUpdated: null, loading: true });
  const inFlight = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setState((s) => ({ ...s, loading: true }));

    try {
      const data = await getServices(controller.signal);
      setState({ data, error: null, lastUpdated: Date.now(), loading: false });
    } catch (e) {
      if (controller.signal.aborted) return; // superseded by a newer request
      setState((s) => ({ ...s, error: toApiError(e), loading: false }));
    }
  }, []);

  useEffect(() => {
    void refresh();

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, intervalMs);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      inFlight.current?.abort();
    };
  }, [refresh, intervalMs]);

  return { ...state, refresh };
}
