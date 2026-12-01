import { ErrorState } from "./components/ErrorState.tsx";
import { LoadingState } from "./components/LoadingState.tsx";
import { ServiceCard } from "./components/ServiceCard.tsx";
import { SummaryBar } from "./components/SummaryBar.tsx";
import { REFRESH_INTERVAL_MS, useServices } from "./hooks/useServices.ts";

export function App() {
  const { data, error, lastUpdated, loading, refresh } = useServices();

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="page-header">
        <h1>Service Status</h1>
        <p className="muted">Internal services · refreshes every {REFRESH_INTERVAL_MS / 1000} seconds</p>
      </header>

      <main id="main" className="page">
        {data ? (
          <>
            <SummaryBar
              services={data.services}
              lastUpdated={lastUpdated}
              refreshing={loading}
              onRefresh={refresh}
            />
            {error && <ErrorState error={error} onRetry={refresh} retrying={loading} staleSince={lastUpdated} />}
            <section aria-labelledby="services-heading">
              <h2 id="services-heading" className="visually-hidden">
                Services
              </h2>
              <ul className="grid">
                {data.services.map((service) => (
                  <li key={service.id}>
                    <ServiceCard service={service} />
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : error ? (
          <ErrorState error={error} onRetry={refresh} retrying={loading} />
        ) : (
          <LoadingState />
        )}
      </main>
    </>
  );
}
