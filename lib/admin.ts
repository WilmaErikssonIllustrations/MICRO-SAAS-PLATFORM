import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

// The platform's admins: users with the role "admin" (Better Auth's admin
// plugin, lib/auth.ts). ADMIN_EMAILS lists addresses that get the role the
// first time they open /admin, so no database access is needed to add one.

/** ADMIN_EMAILS: comma-separated, any case. */
export function isAdminEmail(email: string) {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

type SessionUser = { id: string; email: string; role?: string | null };

export const isAdmin = (user: SessionUser) => user.role === "admin" || isAdminEmail(user.email);

/**
 * The signed-in admin, for /admin and its actions. Others get a 404, and an
 * admin who is signed in as a customer goes back to that customer's dashboard.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.session.impersonatedBy) redirect("/dashboard");
  const user = session.user as SessionUser;
  if (!isAdmin(user)) notFound();
  // The admin plugin checks the stored role when signing in as a customer.
  if (user.role !== "admin") await prisma.user.update({ where: { id: user.id }, data: { role: "admin" } });
  return user;
}
