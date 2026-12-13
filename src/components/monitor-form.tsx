"use client";
import { useState } from "react";
import { Button, Input, Label, Select, Textarea } from "./ui";
import { api, useApi } from "./client-api";
import { useT } from "@/components/lang";

export type MonitorDTO = { id?: string; name: string; type: string; target: string; port: number | null; method: string; headers: string; body: string;
  expectedStatus: string; keyword: string; intervalSec: number; timeoutMs: number; retries: number;
  failThreshold: number; slowMs: number; insecure: boolean; badKeyword: string; basicAuth: string; followRedirects: boolean; tags: string; jsonPath: string; jsonExpected: string; multi?: boolean; parentId: string; watchCert: boolean; watchContent: boolean; secHeaders: boolean };
export const EMPTY: MonitorDTO = { name: "", type: "http", target: "https://", port: null, method: "GET", headers: "{}", body: "", expectedStatus: "200-299", keyword: "", intervalSec: 60, timeoutMs: 10000, retries: 1, failThreshold: 1, slowMs: 0, insecure: false, badKeyword: "", basicAuth: "", followRedirects: true, tags: "", jsonPath: "", jsonExpected: "", parentId: "", watchCert: false, watchContent: false, secHeaders: false };
const PORTS: Record<string, number> = { smtp: 25, imap: 143, postgres: 5432, redis: 6379, minecraft: 25565, source: 27015, grpc: 50051 };
const WITH_PORT = ["smtp", "imap", "udp", "grpc", "postgres", "redis", "minecraft", "source"];

export function MonitorForm({ initial, onDone, onCancel }: { initial: MonitorDTO; onDone: () => void; onCancel: () => void }) {
  const t = useT();
  const [m, setM] = useState<MonitorDTO>(initial);
  const [error, setError] = useState("");
  const { data: others } = useApi<{ id: string; name: string }[]>("/api/monitors");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ up: boolean; latency: number | null; error?: string; info?: string } | null>(null);
  async function test() {
    setError(""); setResult(null); setTesting(true);
    try { setResult(await api("/api/monitors/preview", "POST", { ...m, name: m.name || "test" })); }
    catch (er) { setError((er as Error).message); }
    setTesting(false);
  }
  const nameFromTarget = () => { if (m.name || m.type === "push") return; const host = m.target.replace(/^https?:\/\//, "").split(/[/:?]/)[0]; if (host) set("name", host); };
  const set = <K extends keyof MonitorDTO>(k: K, v: MonitorDTO[K]) => setM((p) => ({ ...p, [k]: v }));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await (m.id ? api(`/api/monitors/${m.id}`, "PATCH", m) : api("/api/monitors", "POST", m)); onDone(); }
    catch (er) { setError((er as Error).message); }
  }
  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <Label className="sm:col-span-2">{t("Name")}<Input required value={m.name} onChange={(e) => set("name", e.target.value)} /></Label>
      <Label>{t("Type")}<Select value={m.type} onChange={(e) => setM((p) => ({ ...p, type: e.target.value, method: e.target.value === "dns" ? "A" : "GET", port: PORTS[e.target.value] ?? (e.target.value === "tcp" ? p.port : null), keyword: "", body: "", jsonPath: "", jsonExpected: "" }))}>
        <option value="http">{t("HTTP(S)")}</option><option value="tcp">{t("TCP port")}</option><option value="ping">{t("Ping (ICMP)")}</option><option value="push">{t("Heartbeat (push)")}</option><option value="dns">{t("DNS record")}</option><option value="domain">{t("Domain expiry")}</option><option value="flow">{t("Multi-step API flow")}</option><option value="smtp">SMTP</option><option value="imap">IMAP</option><option value="udp">UDP</option><option value="websocket">WebSocket</option><option value="grpc">{t("gRPC health")}</option><option value="postgres">{t("PostgreSQL query")}</option><option value="redis">Redis</option><option value="minecraft">{t("Minecraft players")}</option><option value="source">{t("Source players")}</option><option value="docker">{t("Docker container")}</option></Select></Label>
      {m.type !== "push" && m.type !== "flow" && <Label>{m.type === "http" || m.type === "websocket" ? t("URL") : m.type === "docker" ? t("Container name") : t("Host")}<Input required value={m.target} onBlur={nameFromTarget} onChange={(e) => set("target", e.target.value)} placeholder={m.type === "http" ? "https://example.com" : m.type === "websocket" ? "wss://example.com/socket" : m.type === "docker" ? "nginx" : "example.com"} /></Label>}
      {(m.type === "tcp" || m.type === "ping") && <Label>{t("Port")}{m.type === "ping" ? ` ${t("(TCP fallback, optional)")}` : ""}<Input type="number" required={m.type === "tcp"} value={m.port ?? ""} onChange={(e) => set("port", e.target.value ? Number(e.target.value) : null)} /></Label>}
      {WITH_PORT.includes(m.type) && <Label>{t("Port")}<Input type="number" required value={m.port ?? ""} onChange={(e) => set("port", e.target.value ? Number(e.target.value) : null)} /></Label>}
      {(m.type === "udp" || m.type === "websocket") && <><Label>{t("Message to send")}<Input value={m.body} onChange={(e) => set("body", e.target.value)} /></Label>
        <Label>{t("Expected reply (contains)")}<Input value={m.keyword} onChange={(e) => set("keyword", e.target.value)} /></Label></>}
      {m.type === "grpc" && <Label>{t("Service name (empty = whole server)")}<Input value={m.keyword} onChange={(e) => set("keyword", e.target.value)} /></Label>}
      {m.type === "redis" && <><Label>{t("Read-only command")}<Input value={m.body} onChange={(e) => set("body", e.target.value)} placeholder="PING" /></Label>
        <Label>{t("Expected reply (contains)")}<Input value={m.keyword} onChange={(e) => set("keyword", e.target.value)} /></Label>
        <Label>{t("Credentials (user:password)")}<Input type="password" autoComplete="off" value={m.basicAuth} onChange={(e) => set("basicAuth", e.target.value)} /></Label></>}
      {m.type === "postgres" && <><Label>{t("Database")}<Input value={m.jsonPath} onChange={(e) => set("jsonPath", e.target.value)} placeholder="postgres" /></Label>
        <Label>{t("Credentials (user:password)")}<Input type="password" autoComplete="off" value={m.basicAuth} onChange={(e) => set("basicAuth", e.target.value)} /></Label>
        <Label>{t("Query (read-only)")}<Textarea rows={2} value={m.body} onChange={(e) => set("body", e.target.value)} placeholder="SELECT 1" /></Label>
        <Label>{t("Expected first value")}<Input value={m.jsonExpected} onChange={(e) => set("jsonExpected", e.target.value)} /></Label></>}
      {m.type === "flow" && <Label className="sm:col-span-2">{t("Steps (JSON)")}<Textarea rows={9} value={m.body} onChange={(e) => set("body", e.target.value)} placeholder='[\n  {"name": "login", "method": "POST", "url": "https://example.com/api/login", "headers": {"content-type": "application/json"}, "body": "{\\"user\\":\\"demo\\",\\"pass\\":\\"demo\\"}", "extract": {"token": "data.token"}},\n  {"name": "profile", "url": "https://example.com/api/me", "headers": {"authorization": "Bearer {{token}}"}, "assert": {"path": "user.name", "equals": "demo"}}\n]' />
        <span className="block text-[11px] font-normal text-mute">{t("Each step can extract values with a JSON path and reuse them as {{name}} in later steps; add an assertion to check the response.")}</span></Label>}
      {m.type === "domain" && <Label>{t("Alert when fewer than N days remain")}<Input type="number" min={1} value={m.keyword || "30"} onChange={(e) => set("keyword", e.target.value)} /></Label>}
      {m.type === "dns" && <>
        <Label>{t("Record type")}<Select value={m.method} onChange={(e) => set("method", e.target.value)}>{["A", "AAAA", "CNAME", "MX", "TXT", "NS"].map((r) => <option key={r}>{r}</option>)}</Select></Label>
        <Label>{t("Expected value (contains)")}<Input value={m.keyword} onChange={(e) => set("keyword", e.target.value)} placeholder="203.0.113.10" /></Label></>}
      {m.type === "http" && <>
        <Label>{t("Method")}<Select value={m.method} onChange={(e) => set("method", e.target.value)}><option>{t("GET")}</option><option>{t("HEAD")}</option><option>{t("POST")}</option></Select></Label>
        <Label>{t("Expected status")}<Input value={m.expectedStatus} onChange={(e) => set("expectedStatus", e.target.value)} placeholder="200-299" /></Label>
        <Label>{t("Keyword in body")}<Input value={m.keyword} onChange={(e) => set("keyword", e.target.value)} /></Label>
        <Label>{t("Headers (JSON)")}<Textarea rows={2} value={m.headers} onChange={(e) => set("headers", e.target.value)} /></Label>
        {m.method === "POST" && <Label>{t("Request body")}<Textarea rows={2} value={m.body} onChange={(e) => set("body", e.target.value)} /></Label>}
      </>}
      <Label>{m.type === "push" ? t("Expected every (s)") : t("Interval (s)")}<Select value={m.intervalSec} onChange={(e) => set("intervalSec", Number(e.target.value))}>
        {[[30, "30 seconds"], [60, "1 minute"], [120, "2 minutes"], [300, "5 minutes"], [600, "10 minutes"], [1800, "30 minutes"], [3600, "1 hour"], [21600, "6 hours"], [86400, "24 hours"]].concat([[m.intervalSec, `${m.intervalSec} seconds (custom)`]].filter(([v]) => ![30, 60, 120, 300, 600, 1800, 3600, 21600, 86400].includes(v as number))).map(([v, l]) => <option key={v} value={v}>{t(String(l))}</option>)}</Select></Label>
      {m.type !== "push" && <>
        <Label>{t("Timeout (ms)")}<Input type="number" min={1000} value={m.timeoutMs} onChange={(e) => set("timeoutMs", Number(e.target.value))} /></Label>
        <Label>{t("Retries before DOWN")}<Input type="number" min={0} max={5} value={m.retries} onChange={(e) => set("retries", Number(e.target.value))} /></Label>
      </>}
      {m.type !== "push" && <details className="sm:col-span-2 rounded-lg border border-line p-3 text-sm"><summary className="cursor-pointer text-mute">{t("Advanced options")}</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Label>{t("Consecutive failures before DOWN")}<Input type="number" min={1} max={10} value={m.failThreshold} onChange={(e) => set("failThreshold", Number(e.target.value))} /></Label>
          <Label>{t("Slow threshold (ms, 0 = off)")}<Input type="number" min={0} value={m.slowMs} onChange={(e) => set("slowMs", Number(e.target.value))} /></Label>
          <Label>{t("Depends on")}<Select value={m.parentId} onChange={(e) => set("parentId", e.target.value)}><option value="">{t("Nothing")}</option>{others?.filter((x) => x.id !== m.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
            <span className="block text-[11px] font-normal text-mute">{t("No alert while that monitor is down.")}</span></Label>
          {m.type === "http" && <>
            <label className="flex items-center gap-2 text-mute"><input type="checkbox" checked={m.watchCert} onChange={(e) => set("watchCert", e.target.checked)} />{t("Watch for certificate changes")}</label>
            <label className="flex items-center gap-2 text-mute"><input type="checkbox" checked={m.watchContent} onChange={(e) => set("watchContent", e.target.checked)} />{t("Watch for content changes")}</label>
            <label className="flex items-center gap-2 text-mute"><input type="checkbox" checked={m.secHeaders} onChange={(e) => set("secHeaders", e.target.checked)} />{t("Check security headers")}</label>
            <Label>{t("JSON path (e.g. data.status)")}<Input value={m.jsonPath} onChange={(e) => set("jsonPath", e.target.value)} /></Label>
            <Label>{t("Expected JSON value")}<Input value={m.jsonExpected} onChange={(e) => set("jsonExpected", e.target.value)} placeholder="ok" /></Label>
            <Label>{t("Forbidden keyword (DOWN if found)")}<Input value={m.badKeyword} onChange={(e) => set("badKeyword", e.target.value)} /></Label>
            <Label>{t("Basic auth (user:password)")}<Input type="password" autoComplete="off" value={m.basicAuth} onChange={(e) => set("basicAuth", e.target.value)} /></Label>
            <label className="flex items-center gap-2 text-mute"><input type="checkbox" checked={m.insecure} onChange={(e) => set("insecure", e.target.checked)} />{t("Accept invalid / self-signed certificate")}</label>
            <label className="flex items-center gap-2 text-mute"><input type="checkbox" checked={m.followRedirects} onChange={(e) => set("followRedirects", e.target.checked)} />{t("Follow redirects")}</label></>}
        </div></details>}
      {["http", "tcp", "ping", "dns"].includes(m.type) && <label className="flex items-center gap-2 text-sm text-mute sm:col-span-2"><input type="checkbox" checked={!!m.multi} onChange={(e) => setM((p) => ({ ...p, multi: e.target.checked }))} />{t("Check from all locations (remote probes vote; DOWN only if most locations fail)")}</label>}
      <Label className="sm:col-span-2">{t("Tags (comma-separated)")}<Input value={m.tags} onChange={(e) => set("tags", e.target.value)} placeholder="prod, eu, database" /></Label>
      {error && <p className="text-sm text-bad sm:col-span-2">{error}</p>}
      {result && <p role="status" className={`text-sm sm:col-span-2 ${result.up ? "text-ok" : "text-bad"}`}>{result.up ? `${t("Check succeeded")} · ${result.latency ?? "?"} ms${result.info ? ` · ${result.info}` : ""}` : `${t("Check failed")} · ${result.error}`}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button>{t("Save")}</Button>{m.type !== "push" && <Button type="button" variant="ghost" disabled={testing} onClick={test}>{testing ? t("Testing…") : t("Test before saving")}</Button>}<Button safe type="button" variant="ghost" onClick={onCancel}>{t("Cancel")}</Button></div>
    </form>
  );
}
