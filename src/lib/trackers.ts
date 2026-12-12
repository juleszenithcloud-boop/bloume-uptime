import { and, eq } from "drizzle-orm";
import { db, externalRefs } from "@/db";

type Ev = { kind: string; monitor: string; monitorId?: string; target?: string; message: string; at: number; channelId?: string };
type Cfg = Record<string, string>;
const T = 12000;
const text = (ev: Ev) => `${ev.message}\n\nTarget: ${ev.target ?? "-"}\nDetected: ${new Date(ev.at).toISOString()}`;
const refs = async (ev: Ev) => await db.select().from(externalRefs).where(and(eq(externalRefs.channelId, ev.channelId ?? ""), eq(externalRefs.monitorId, ev.monitorId ?? ev.monitor)));
const addRef = async (ev: Ev, ref: string) => { if (ev.channelId) await db.insert(externalRefs).values({ channelId: ev.channelId, monitorId: ev.monitorId ?? ev.monitor, ref }); };
const dropRef = async (id: string) => { await db.delete(externalRefs).where(eq(externalRefs.id, id)); };

// ---------- Jira Cloud ----------
const adf = (s: string) => ({ type: "doc", version: 1, content: s.split("\n\n").map((p) => ({ type: "paragraph", content: [{ type: "text", text: p.slice(0, 3000) || " " }] })) });
export function jiraHost(domain: string) {
  const d = String(domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(d)) throw new Error("Invalid Jira domain");
  return d;
}
export async function jira(cfg: Cfg, ev: Ev) {
  const base = `https://${jiraHost(cfg.domain)}/rest/api/3`;
  const headers = { authorization: "Basic " + Buffer.from(`${cfg.email}:${cfg.token}`).toString("base64"), "content-type": "application/json", accept: "application/json" };
  const call = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(base + path, { ...init, headers, signal: AbortSignal.timeout(T) });
    if (!r.ok) throw new Error(`Jira HTTP ${r.status}`);
    return r.status === 204 ? null : ((await r.json().catch(() => null)) as Record<string, unknown> | null);
  };
  if (ev.kind === "test") { await call(`/project/${encodeURIComponent(cfg.project)}`); return; }
  if (ev.kind === "down") {
    const j = await call("/issue", { method: "POST", body: JSON.stringify({ fields: { project: { key: cfg.project }, summary: `🔴 ${ev.monitor} is down`.slice(0, 250), issuetype: { name: cfg.issueType || "Task" }, description: adf(text(ev)), labels: ["bloume-uptime"] } }) });
    if (j?.key) await addRef(ev, String(j.key));
  } else if (ev.kind === "up") {
    for (const r of await refs(ev)) {
      try {
        await call(`/issue/${encodeURIComponent(r.ref)}/comment`, { method: "POST", body: JSON.stringify({ body: adf(`✅ Recovered at ${new Date(ev.at).toISOString()}`) }) });
        const tr = (await call(`/issue/${encodeURIComponent(r.ref)}/transitions`)) as { transitions?: { id: string; to?: { statusCategory?: { key?: string } } }[] } | null;
        const done = tr?.transitions?.find((t) => t.to?.statusCategory?.key === "done");
        if (done) await call(`/issue/${encodeURIComponent(r.ref)}/transitions`, { method: "POST", body: JSON.stringify({ transition: { id: done.id } }) });
      } finally { await dropRef(r.id); }
    }
  }
}

// ---------- Linear ----------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function linear(cfg: Cfg, ev: Ev) {
  const gql = async (query: string, variables: Record<string, unknown> = {}) => {
    const r = await fetch("https://api.linear.app/graphql", { method: "POST", headers: { authorization: cfg.token, "content-type": "application/json" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(T) });
    if (!r.ok) throw new Error(`Linear HTTP ${r.status}`);
    const j = (await r.json()) as { data?: Record<string, any>; errors?: { message?: string }[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (j.errors?.length) throw new Error(`Linear: ${String(j.errors[0].message).slice(0, 120)}`);
    return j.data ?? {};
  };
  const teamId = async () => {
    if (UUID.test(cfg.team)) return cfg.team;
    const d = await gql("query($k:String!){teams(filter:{key:{eq:$k}}){nodes{id}}}", { k: cfg.team.toUpperCase() });
    const id = d.teams?.nodes?.[0]?.id;
    if (!id) throw new Error("Linear team not found");
    return String(id);
  };
  if (ev.kind === "test") { await teamId(); return; }
  if (ev.kind === "down") {
    const d = await gql("mutation($i:IssueCreateInput!){issueCreate(input:$i){success issue{id identifier}}}", { i: { teamId: await teamId(), title: `🔴 ${ev.monitor} is down`.slice(0, 250), description: text(ev), priority: 2 } });
    if (d.issueCreate?.issue?.id) await addRef(ev, String(d.issueCreate.issue.id));
  } else if (ev.kind === "up") {
    const list = await refs(ev);
    if (!list.length) return;
    const tid = await teamId();
    const st = await gql("query($t:String!){team(id:$t){states{nodes{id type}}}}", { t: tid });
    const done = (st.team?.states?.nodes as { id: string; type: string }[] | undefined)?.find((s) => s.type === "completed");
    for (const r of list) {
      try {
        await gql("mutation($i:CommentCreateInput!){commentCreate(input:$i){success}}", { i: { issueId: r.ref, body: `✅ Recovered at ${new Date(ev.at).toISOString()}` } });
        if (done) await gql("mutation($id:String!,$s:String!){issueUpdate(id:$id,input:{stateId:$s}){success}}", { id: r.ref, s: done.id });
      } finally { await dropRef(r.id); }
    }
  }
}
