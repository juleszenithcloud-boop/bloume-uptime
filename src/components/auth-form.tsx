"use client";
import { useState } from "react";
import { Activity } from "lucide-react";
import { Button, Card, Input, Label } from "./ui";
import { api } from "./client-api";
import { LangSwitch, useT } from "@/components/lang";

export function AuthForm({ mode, token, email: invited, sso, ssoFailed }: { mode: "setup" | "login" | "invite"; token?: string; email?: string; sso?: string; ssoFailed?: boolean }) {
  const t = useT();
  const [email, setEmail] = useState(invited ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { await api(mode === "setup" ? "/api/setup" : mode === "invite" ? "/api/invite" : "/api/auth/login", "POST", { email, password, code, token }); window.location.href = "/dashboard"; }
    catch (er) { const m = (er as Error).message; if (/two-factor|deux facteurs/i.test(m)) setNeedCode(true); setError(/required|requis/i.test(m) ? "" : m); setBusy(false); }
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="absolute right-4 top-4"><LangSwitch /></div>
      <Card className="w-full max-w-sm p-6">
        <div className="mb-6 flex items-center gap-2 text-white"><Activity className="h-5 w-5 text-ok" /><span className="font-semibold">{t("Bloume Uptime")}</span></div>
        <h1 className="mb-1 text-lg font-semibold text-white">{mode === "setup" ? t("Create admin account") : mode === "invite" ? t("Join the team") : t("Sign in")}</h1>
        <p className="mb-5 text-sm text-mute">{mode === "setup" ? t("First run: set up the administrator.") : mode === "invite" ? t("Choose your password.") : t("Welcome back.")}</p>
        <form onSubmit={submit} className="space-y-4">
          <Label>{t("Email")}<Input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Label>
          <Label>{t("Password")}<Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Label>
          {needCode && <Label>{t("Two-factor code")}<Input inputMode="numeric" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" /></Label>}
          {error && <p className="text-sm text-bad">{error}</p>}
          <Button className="w-full" disabled={busy}>{mode === "login" ? t("Sign in") : t("Create account")}</Button>
        </form>
        {ssoFailed && <p className="mt-3 text-sm text-bad">{t("Single sign-on failed. No matching account, or two-factor is enabled on it.")}</p>}
        {sso && <a href="/api/auth/oidc" className="mt-3 block rounded-md border border-line px-3 py-1.5 text-center text-sm text-fg hover:bg-panel2">{t("Sign in with {name}", { name: sso })}</a>}
      </Card>
    </main>
  );
}
