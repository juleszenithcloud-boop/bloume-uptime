import { cn } from "@/lib/cn";
const BG = { dark: "bg-[#08090a] border-[#26272c]", midnight: "bg-[#060814] border-[#20284e]", light: "bg-[#fafafb] border-[#e4e4e7]" };
const BLK = { dark: "bg-[#26272c]", midnight: "bg-[#202a54]", light: "bg-[#e4e4e7]" };
export function TemplateThumb({ theme, layout, accent }: { theme: "dark" | "light" | "midnight"; layout: string; accent: string }) {
  const bar = <div className="flex gap-[1px]">{Array.from({ length: 14 }).map((_, i) => <i key={i} className="h-2 flex-1 rounded-[1px]" style={{ background: i === 9 ? "#f5a524" : "#3ecf8e" }} />)}</div>;
  return (
    <div className={cn("h-24 overflow-hidden rounded-md border p-2", BG[theme])}>
      <div className="mb-1.5 h-2 w-12 rounded" style={{ background: accent }} />
      <div className="mb-1.5 h-2.5 rounded bg-ok/30" />
      {layout === "cards" ? <div className="grid grid-cols-2 gap-1">{[0, 1, 2, 3].map((i) => <div key={i} className={cn("space-y-1 rounded p-1", BLK[theme])}><div className="h-1 w-6 rounded bg-mute/40" />{bar}</div>)}</div>
        : layout === "compact" ? <div className="space-y-1">{[0, 1, 2, 3].map((i) => <div key={i} className={cn("flex items-center justify-between rounded px-1 py-1", BLK[theme])}><div className="h-1 w-8 rounded bg-mute/40" /><div className="h-1.5 w-1.5 rounded-full bg-ok" /></div>)}</div>
        : <div className="space-y-1.5">{[0, 1].map((i) => <div key={i} className="space-y-1"><div className="h-1 w-10 rounded bg-mute/40" />{bar}</div>)}</div>}
    </div>
  );
}
