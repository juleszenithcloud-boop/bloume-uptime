import { redirect } from "next/navigation";
import { getSessionUser, userCount } from "@/lib/auth";
import { Sidebar } from "@/components/nav";
import { Palette } from "@/components/palette";
import { RoleProvider } from "@/components/role";
import { Toaster } from "@/components/overlay";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  if ((await userCount()) === 0) redirect("/setup");
  const u = await getSessionUser();
  if (!u) redirect("/login");
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <RoleProvider role={u.role}><Sidebar email={u.email} role={u.role} />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-9"><div className="mx-auto max-w-5xl">{children}</div></main>
      <Toaster /><Palette /></RoleProvider>
    </div>
  );
}
