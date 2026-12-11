import { landDots } from "@/lib/world";

export type MapPoint = { name: string; lat: number; lon: number; up: boolean; latency?: number | null };
const W = 720, H = 340;
const x = (lon: number) => ((lon + 180) / 360) * W;
const y = (lat: number) => ((84 - lat) / 142) * H; // visible band: 84°N → -58°S

/** Dot-matrix world map (pure SVG, server-renderable) with one marker per check location. */
export function WorldMap({ points }: { points: MapPoint[] }) {
  const dots = landDots(3);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Check locations" className="h-auto w-full">
      <g fill="rgb(var(--mute))" opacity=".35">{dots.map(([lo, la], i) => <circle key={i} cx={x(lo)} cy={y(la)} r="1.5" />)}</g>
      {points.map((p) => {
        const c = p.up ? "#3ecf8e" : "#f31260";
        return (
          <g key={p.name} transform={`translate(${x(p.lon)} ${y(p.lat)})`}>
            <circle r="9" fill={c} opacity=".25"><animate attributeName="r" values="5;13;5" dur="2.4s" repeatCount="indefinite" /><animate attributeName="opacity" values=".4;0;.4" dur="2.4s" repeatCount="indefinite" /></circle>
            <circle r="4" fill={c} stroke="rgb(var(--bg))" strokeWidth="1.5" />
            <title>{`${p.name}${p.latency != null ? ` · ${p.latency} ms` : ""}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
