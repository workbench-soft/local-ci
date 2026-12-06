/** Lightweight server placeholder while runner, PR and workflow snapshots load. */
export default function LoadingBuilds() {
  return (
    <main className="stack" aria-busy="true" aria-live="polite">
      <h1 className="sr-only">Loading builds</h1>
      {['Building on this PC', 'Other runners', 'My pull requests'].map((label) => (
        <section className="card" key={label} aria-label={label}>
          <div className="card-head">
            <h2>{label}</h2>
            <span className="muted small">Loading…</span>
          </div>
          <div className="skeleton" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </section>
      ))}
    </main>
  );
}
