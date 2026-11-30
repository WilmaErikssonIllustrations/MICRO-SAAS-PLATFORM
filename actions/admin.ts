"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { auth } from "@/lib/auth";

/** Signs the admin in as a customer (for an hour at most), on their dashboard. */
export async function impersonateUser(userId: string) {
  await requireAdmin();
  await auth.api.impersonateUser({ body: { userId: String(userId) }, headers: await headers() });
  redirect("/dashboard");
}

/** Back from a customer's account to the admin's own, on /admin. */
export async function stopImpersonating() {
  try {
    await auth.api.stopImpersonating({ headers: await headers() });
  } catch (error) {
    // E.g. the customer session ran out: sign in again.
    console.error("Failed to stop impersonating", error);
    redirect("/sign-in");
  }
  redirect("/admin");
}
