export function LoadingState({ count = 5 }: { count?: number }) {
  return (
    <div aria-busy="true">
      <p role="status" className="visually-hidden">
        Loading service status…
      </p>
      <div className="skeleton skeleton--summary" aria-hidden="true" />
      <ul className="grid" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="skeleton skeleton--card" />
        ))}
      </ul>
    </div>
  );
}
