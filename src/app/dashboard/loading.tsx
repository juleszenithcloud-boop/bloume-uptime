export default function Loading() {
  return (<div className="space-y-4"><div className="h-7 w-40 animate-pulse rounded bg-panel2" />{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-panel" />)}</div>);
}
