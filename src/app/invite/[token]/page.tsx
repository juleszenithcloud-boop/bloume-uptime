import { AuthForm } from "@/components/auth-form";
import { findInvite } from "@/lib/invites";
import { getT } from "@/lib/i18n-server";
export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" as const };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await findInvite(token);
  if (!invite) return <main className="flex min-h-screen items-center justify-center p-4 text-mute">{(await getT())("Link expired or invalid")}</main>;
  return <AuthForm mode="invite" token={token} email={invite.email} />;
}
