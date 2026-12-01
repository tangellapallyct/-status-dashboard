# Service Status Dashboard

A dashboard showing the live status of internal services: **Authentication, Payments, Notifications, Search and AI**. The data is mocked, as the brief allows, but it changes over time like a real system, so the UI's refresh, incident and error handling all get exercised.

**Option chosen:** Option 2, Service Status Dashboard.

## Running it

Requires **Node 22.18+**. The server runs its TypeScript directly with Node's built-in type stripping, so there's no server build step.

```bash
npm install
npm run dev          # API on :4000 + UI on http://localhost:5173 (one command)
npm test             # server API tests + client component tests
npm run typecheck

# production-style: one process serves the API and the built UI
npm run build && npm start   # http://127.0.0.1:4000
```

### Seeing the error handling

```bash
FAILURE_RATE=0.5 npm run dev    # half of /api/services calls return 503
TICK_INTERVAL_MS=1000 npm run dev  # statuses change faster
```

With `FAILURE_RATE` set, the dashboard keeps showing the last good data with the warning "Couldn't refresh. Showing data from 1 minute ago", plus a request ID and a retry button. It never goes blank.

| Variable           | Default     | Meaning                                           |
| ------------------ | ----------- | ------------------------------------------------- |
| `PORT`             | `4000`      | API port                                          |
| `HOST`             | `127.0.0.1` |                                                   |
| `LOG_LEVEL`        | `info`      | pino level (`silent` in tests)                    |
| `TICK_INTERVAL_MS` | `5000`      | How often the mock re-checks every service        |
| `FAILURE_RATE`     | `0`         | 0–1, share of list requests that fail (demo only) |

Invalid values fail at startup with a clear message, not later at runtime.

## Project layout

```
status-dashboard/
├── README.md
├── package.json              root scripts: one command runs client and server (npm workspaces)
├── tsconfig.base.json        shared TypeScript settings
├── shared/
│   └── types.ts              Service, Status (up/degraded/down), Incident: the API contract
├── server/                   Node + Express API
│   └── src/
│       ├── index.ts          config, starts the server and simulator, graceful shutdown
│       ├── app.ts            middleware and routes (no I/O, so tests drive it in-process)
│       ├── routes/services.ts    GET /api/services, GET /api/services/:id, GET /health
│       ├── data/mockServices.ts  mocked services with simulated status changes
│       ├── middleware/
│       │   ├── requestId.ts  adds an ID to every request for tracing
│       │   ├── logger.ts     structured logging (pino)
│       │   └── errorHandler.ts   one consistent error format
│       └── tests/services.test.ts
└── client/                   React + Vite UI
    └── src/
        ├── main.tsx, App.tsx
        ├── api/client.ts     fetch wrapper: timeouts, cancellation, typed errors
        ├── hooks/useServices.ts  loads data and refreshes every 30 seconds
        ├── components/
        │   ├── SummaryBar.tsx    "4 of 5 services operational"
        │   ├── ServiceCard.tsx   one card per service + on-demand incident history
        │   ├── StatusBadge.tsx   colour plus text label, not colour alone
        │   ├── LoadingState.tsx
        │   └── ErrorState.tsx
        └── tests/StatusBadge.test.tsx
```

## API

| Method | Path                | Response                                                        |
| ------ | ------------------- | --------------------------------------------------------------- |
| `GET`  | `/api/services`     | `{ services: Service[], generatedAt }`                          |
| `GET`  | `/api/services/:id` | `ServiceDetail` (adds `incidents[]`), `404` unknown, `400` malformed id |
| `GET`  | `/health`           | `{ status: "ok" }` (excluded from access logs)                  |

Every error has the same shape, defined once in `shared/types.ts`:

```json
{ "error": { "code": "SERVICE_NOT_FOUND", "message": "No service with id \"billing\".", "requestId": "…" } }
```

Status responses are sent with `Cache-Control: no-store`, because a cached "all green" is the worst possible bug for a status page.

## Decisions and tradeoffs

- **Shared types package.** `shared/types.ts` is the contract between client and server. It's type-only (`import type`), so it needs no build and adds nothing at runtime. Changing a field breaks the typecheck on both sides, so they can't drift apart.
- **Express + pino.** Express is the most familiar choice for whoever picks this up next. pino gives structured JSON logs. The middleware is split into small single-purpose files (`requestId`, `logger`, `errorHandler`) so each can be read and tested alone.
- **No server build step.** Node 22.18+ runs `.ts` files directly. The cost: only erasable TypeScript syntax is allowed (no enums or parameter properties), which `erasableSyntaxOnly` enforces. The benefit: one less build pipeline, and the code that runs is exactly the code you read.
- **The mock sits behind an interface.** Routes depend on `ServiceStore`, not on the mock. Real health checks (Prometheus, Datadog, a Statuspage API) would replace one file. Randomness and the clock are injected, so the simulation tests are deterministic.
- **Polling, not WebSockets or SSE.** A 30-second poll is simple, works through every proxy, and fits how fast humans read a status page. The hook pauses polling in background tabs and refreshes when the tab comes back. If we ever needed second-by-second updates, Server-Sent Events would be the next step.
- **Stale data beats no data, but only when it's labelled.** If a refresh fails, the UI keeps the last good data and clearly says how old it is. A status page should never go blank during an incident, and it should never present old data as current.
- **Request safety.** Every fetch has an 8-second timeout, and starting a new refresh cancels the one still in flight, so a slow old response can't overwrite a newer one.
- **Incident history loads on demand.** `GET /api/services/:id` is only called when someone expands a card, which keeps the 30-second poll small.

### Accessibility
- Status is never shown by colour alone: every badge has a text label and a different icon shape (✓ circle / ! rounded square / ✕ square).
- The overall summary is an `aria-live` region, so screen-reader users hear when it changes. The "updated X ago" timer is deliberately *not* live, because it would announce every few seconds.
- Proper landmarks and headings, a skip link, `aria-expanded`/`aria-controls` on the history toggles, `role="alert"` for errors, a visible focus ring, and support for dark mode and `prefers-reduced-motion`.

### Observability
- Each request gets an `x-request-id`. A valid incoming one is honoured, so traces from a load balancer or caller continue; malformed ones are replaced so they can't inject junk into logs.
- The ID appears in the response header, every log line and every error body, and the UI shows it in error messages so users can quote it in a bug report.
- Access logs set their level by outcome (5xx = error, 4xx = warn). `/health` is excluded so load-balancer probes don't drown out real traffic.
- Unexpected errors are logged in full but returned as a generic 500, so internals never leak (there's a test for this).

## Assumptions

- It's an internal tool on a trusted network, so there's no authentication.
- Five fixed services. Adding one is a one-line change in `mockServices.ts`.
- "Uptime" means the share of the last 1,000 health checks that passed, not a calendar-based SLA.
- State is in memory: restarting the server resets the simulation. That's fine for mocked data.

## Deliberately not built

- **Auth, Docker, CI, deployment.** The brief said these weren't expected, and they wouldn't show anything specific to this problem.
- **A real database.** There is nothing real to persist, and adding one would only add setup.
- **Charts.** Latency and uptime sparklines would be nice, but they need historical data, and I'd rather spend the time on solid error and refresh behaviour.

## With another day

1. **Real health checks:** a `ServiceStore` that probes real endpoints (with timeouts and retries), or reads from Prometheus.
2. **History:** store check results, then add 24-hour latency sparklines and a 90-day uptime bar per service.
3. **Push updates** with Server-Sent Events, so incidents appear instantly.
4. **Incident management:** let on-call engineers post updates ("Identified", "Monitoring") instead of auto-generated titles.
5. **Metrics endpoint:** Prometheus `/metrics` for the API itself (request rate, latency, error rate).
6. **More tests:** the `useServices` hook (fake timers, stale-data path), plus Playwright end-to-end tests and axe-core accessibility checks.
