import { redirect } from "next/navigation";
import { userCount, getSessionUser } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";
import { oidcConfig } from "@/lib/oidc";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if ((await userCount()) === 0) redirect("/setup");
  if (await getSessionUser()) redirect("/dashboard");
  const { error } = await searchParams;
  return <AuthForm mode="login" sso={oidcConfig()?.label} ssoFailed={error === "sso"} />;
}
