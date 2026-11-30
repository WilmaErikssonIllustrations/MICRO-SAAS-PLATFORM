import { Suspense } from "react";
import { stopImpersonating } from "@/actions/admin";
import { getSession } from "@/lib/current-user";

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <>
      {children}
      <Suspense>
        <ImpersonationBanner />
      </Suspense>
    </>
  );
}

/**
 * While an admin is signed in as a customer: whose account this is, and the
 * way back to /admin. Fixed at the bottom, over the dashboard and the editor.
 */
async function ImpersonationBanner() {
  const session = await getSession();
  if (!session?.session.impersonatedBy) return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-[2000] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-fuchsia-600 py-1.5 pr-1.5 pl-4 text-sm text-white shadow-2xl shadow-black/40"
    >
      <span className="truncate">
        Admin: du är inloggad som <strong className="font-semibold">{session.user.email}</strong>
      </span>
      <form action={stopImpersonating}>
        <button
          type="submit"
          className="rounded-full bg-white px-3 py-1 text-xs font-semibold whitespace-nowrap text-fuchsia-700 hover:bg-fuchsia-50"
        >
          Tillbaka till admin
        </button>
      </form>
    </div>
  );
}
