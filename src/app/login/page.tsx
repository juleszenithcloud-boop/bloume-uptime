import { redirect } from "next/navigation";
import { userCount, getSessionUser } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";
export const dynamic = "force-dynamic";
export default async function Page() {
  if ((await userCount()) === 0) redirect("/setup");
  if (await getSessionUser()) redirect("/dashboard");
  return <AuthForm mode="login" />;
}
