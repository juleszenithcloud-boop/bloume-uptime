"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Card, Input, Label, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useT } from "@/components/lang";

type S = { id: string; createdAt: number; ua: string; current: boolean };
type U = { id: string; email: string; role: string; totp: boolean };
type A = { id: number; ts: number; actor: string; action: string; detail: string };

export default function Security() {
  const t = useT();
  const { data: tf, reload: reloadTf } = useApi<{ enabled: boolean }>("/api/account/2fa");
  const { data: sessions, reload: reloadS } = useApi<S[]>("/api/sessions");
  const { data: users, reload: reloadU } = useApi<U[]>("/api/users");
  const [q, setQ] = useState("");
  const { data: audit } = useApi<A[]>(`/api/audit?q=${encodeURIComponent(q)}`, 15000);
  const [link, setLink] = useState("");
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [nu, setNu] = useState({ email: "", password: "", role: "viewer" });
  const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="mb-3 mt-8 text-sm font-semibold text-fg">{children}</h2>;
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(t(ok)); } catch (e) { toast((e as Error).message, false); } };
  return (
    <>
      <PageTitle title={t("Security")} />
      <H2>{t("Two-factor authentication")}</H2>
      <Card className="p-5">
        {tf?.enabled ? (
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/api/account/2fa", "POST", { action: "disable", password: pw }); setPw(""); reloadTf(); }, "Two-factor disabled"); }}>
            <span className="mr-auto text-sm text-ok">✓ {t("Enabled")}</span>
            <Label>{t("Password")}<Input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></Label><Button variant="danger">{t("Disable")}</Button></form>
        ) : setup ? (
          <div className="flex flex-wrap items-center gap-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}<img src={setup.qr} alt="QR" className="h-36 w-36 rounded-lg bg-white p-1" />
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/api/account/2fa", "POST", { action: "enable", code }); setSetup(null); setCode(""); reloadTf(); }, "Two-factor enabled"); }}>
              <p className="text-sm text-mute">{t("Scan the QR code with your authenticator app, or enter this key:")} <code className="text-accent">{setup.secret}</code></p>
              <Label>{t("6-digit code")}<Input inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} /></Label><Button>{t("Verify and enable")}</Button></form>
          </div>
        ) : (<div className="flex items-center justify-between"><span className="text-sm text-mute">{t("Protect your account with a one-time code (Google Authenticator, Authy, 1Password…).")}</span>
          <Button onClick={() => run(async () => setSetup(await api("/api/account/2fa", "POST", { action: "setup" })), "Scan the QR code")}>{t("Set up")}</Button></div>)}
      </Card>

      <H2>{t("Active sessions")}</H2>
      <Card>
        {sessions?.map((s) => (<div key={s.id} className="flex items-center justify-between border-b border-line px-4 py-3 text-sm last:border-0">
          <div><div className="max-w-md truncate text-fg">{s.ua || "—"} {s.current && <span className="ml-2 rounded bg-accent/20 px-1.5 text-xs text-accent">{t("this device")}</span>}</div><div className="text-xs text-mute">{s.createdAt ? new Date(s.createdAt).toLocaleString() : ""}</div></div>
          {!s.current && <button className="text-mute hover:text-bad" onClick={() => run(async () => { await api(`/api/sessions/${s.id}`, "DELETE"); reloadS(); }, "Session revoked")}><Trash2 className="h-4 w-4" /></button>}</div>))}
        {(sessions?.length ?? 0) > 1 && <div className="p-3"><Button variant="ghost" onClick={() => run(async () => { await api("/api/sessions", "DELETE"); reloadS(); }, "Other sessions signed out")}>{t("Sign out all other sessions")}</Button></div>}
      </Card>

      {users && <>
        <H2>{t("Users")}</H2>
        <Card className="mb-3 p-4"><form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/api/users", "POST", nu); setNu({ email: "", password: "", role: "viewer" }); reloadU(); }, "User created"); }}>
          <Input type="email" required placeholder="email" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} />
          <Input type="password" required minLength={8} placeholder={t("Password")} value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} />
          <Select value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}><option value="viewer">{t("Viewer (read-only)")}</option><option value="editor">{t("Editor")}</option><option value="admin">Admin</option></Select><Button>{t("Add user")}</Button></form></Card>
        <Card className="mb-3 space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-mute"><span className="mr-auto">{t("Or send an invitation link (single use, valid 7 days):")}</span>
            {(["viewer", "editor", "admin"] as const).map((role) => <Button key={role} variant="ghost" onClick={() => run(async () => { const r = await api<{ path: string }>("/api/invites", "POST", { role }); setLink(window.location.origin + r.path); }, "Link created")}>{role === "viewer" ? t("Viewer (read-only)") : role === "editor" ? t("Editor") : "Admin"}</Button>)}</div>
          {link && <div className="flex gap-2"><Input readOnly value={link} onFocus={(e) => e.target.select()} /><Button variant="ghost" onClick={() => { navigator.clipboard.writeText(link); toast(t("Link copied")); }}>{t("Copy")}</Button></div>}
        </Card>
        <Card>{users.map((u) => (<div key={u.id} className="flex items-center justify-between border-b border-line px-4 py-3 text-sm last:border-0"><span className="text-fg">{u.email} <span className="ml-2 text-xs text-mute">{u.role}{u.totp ? " · 2FA" : ""}</span></span>
          <button className="text-mute hover:text-bad" onClick={() => run(async () => { await api(`/api/users/${u.id}`, "DELETE"); reloadU(); }, "User deleted")}><Trash2 className="h-4 w-4" /></button></div>))}</Card>
      </>}

      {audit && <>
        <H2>{t("Audit log")}</H2>
        <Input className="mb-2" placeholder={t("Filter by user or action")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Card>{audit.length === 0 && <p className="p-4 text-sm text-mute">—</p>}
          {audit.slice(0, q ? 200 : 40).map((a) => (<div key={a.id} className="flex flex-wrap gap-x-4 border-b border-line px-4 py-2 text-xs last:border-0"><span className="text-mute">{new Date(a.ts).toLocaleString()}</span><span className="text-fg">{a.actor}</span><code className="text-accent">{a.action}</code><span className="text-mute">{a.detail}</span></div>))}</Card>
      </>}
    </>
  );
}
