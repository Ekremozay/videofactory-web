export function StatusPill({ status, children }) {
  return <span className={`status-pill status-pill-${status || "ok"}`}>{children || status}</span>;
}
