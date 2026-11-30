import type { Metadata } from "next";
import { domainToUnicode } from "node:url";
import { Suspense } from "react";
import { impersonateUser } from "@/actions/admin";
import { signOut } from "@/actions/auth";
import { AuroraBackdrop, BrandLink } from "@/components/aurora-backdrop";
import { requireAdmin } from "@/lib/admin";
import { platformSiteUrl } from "@/lib/domains";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Admin – Website Builder" };

const dateFormat = new Intl.DateTimeFormat("sv-SE", { dateStyle: "medium", timeZone: "Europe/Stockholm" });

// Every customer and their website, for the platform's admins
// (lib/admin.ts). "Logga in som" opens the customer's own dashboard.
export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <div className="relative isolate flex-1 bg-zinc-950 text-white scheme-dark">
      <AuroraBackdrop />
      <header className="border-b border-white/10 bg-zinc-950/40 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <BrandLink />
            <span className="rounded-full bg-fuchsia-500/20 px-2.5 py-0.5 text-xs font-semibold text-fuchsia-200">Admin</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <a href="/dashboard" className="font-medium text-zinc-300 hover:text-white">
              Min hemsida
            </a>
            <form action={signOut}>
              <button
                type="submit"
                className="rounded-md border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-zinc-200 hover:bg-white/10"
              >
                Logga ut
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 pt-10 pb-16">
        <h1 className="text-3xl font-bold tracking-tight">Kunder</h1>
        <p className="mt-2 text-zinc-400">
          Alla konton och deras webbplatser. &quot;Logga in som&quot; visar kundens dashboard och editor, i högst en timme.
        </p>
        <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-white/5" />}>
          <Customers searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Customers({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const admin = await requireAdmin();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";

  const where = query
    ? {
        OR: [
          { email: { contains: query, mode: "insensitive" as const } },
          { name: { contains: query, mode: "insensitive" as const } },
          { websites: { some: { subdomain: { contains: query.toLowerCase() } } } },
          { websites: { some: { customDomain: { contains: query.toLowerCase() } } } },
        ],
      }
    : {};

  const [users, totals] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        websites: {
          orderBy: { createdAt: "asc" },
          take: 1,
          select: {
            subdomain: true,
            customDomain: true,
            published: true,
            title: true,
            updatedAt: true,
            _count: { select: { pages: true, formSubmissions: true } },
          },
        },
      },
    }),
    Promise.all([
      prisma.user.count(),
      prisma.website.count({ where: { published: true } }),
      prisma.formSubmission.count(),
    ]),
  ]);
  const [userCount, publishedCount, answerCount] = totals;

  return (
    <div className="mt-8 space-y-6">
      <dl className="grid gap-3 sm:grid-cols-3">
        <Stat label="Kunder" value={userCount} />
        <Stat label="Publicerade webbplatser" value={publishedCount} />
        <Stat label="Formulärsvar totalt" value={answerCount} />
      </dl>

      <form className="flex gap-2" role="search">
        <input
          name="q"
          defaultValue={query}
          placeholder="Sök på e-post, namn eller adress"
          aria-label="Sök kunder"
          className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 text-sm placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
        />
        <button type="submit" className="rounded-lg bg-white/10 px-4 text-sm font-semibold hover:bg-white/15">
          Sök
        </button>
        {query && (
          <a href="/admin" className="flex items-center rounded-lg px-3 text-sm text-zinc-300 hover:bg-white/5">
            Rensa
          </a>
        )}
      </form>

      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/5 shadow-2xl shadow-black/30 backdrop-blur-xl">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-white/10 text-xs tracking-wide text-zinc-400 uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Kund</th>
              <th className="px-4 py-3 font-semibold">Webbplats</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Sidor</th>
              <th className="px-4 py-3 text-right font-semibold">Svar</th>
              <th className="px-4 py-3 font-semibold">Skapad</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {users.map((user) => {
              const site = user.websites[0];
              const isSelf = user.id === admin.id;
              return (
                <tr key={user.id} className="align-top hover:bg-white/[0.03]">
                  <td className="px-4 py-3">
                    <p className="font-medium break-all">{user.email}</p>
                    {user.role === "admin" && <p className="text-xs text-fuchsia-300">Admin</p>}
                  </td>
                  <td className="px-4 py-3">
                    {site ? (
                      <>
                        <p className="font-medium">{site.title}</p>
                        <a
                          href={platformSiteUrl(site.subdomain)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs break-all text-violet-300 hover:underline"
                        >
                          {site.subdomain}
                        </a>
                        {site.customDomain && (
                          <p className="text-xs break-all text-zinc-400">{domainToUnicode(site.customDomain)}</p>
                        )}
                      </>
                    ) : (
                      <span className="text-zinc-500">–</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {site?.published ? (
                      <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-xs font-medium text-green-300">Publicerad</span>
                    ) : (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-zinc-300">Utkast</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{site?._count.pages ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{site?._count.formSubmissions ?? 0}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-zinc-400">{dateFormat.format(user.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {/* The admin plugin doesn't sign in as other admins. */}
                    {!isSelf && user.role !== "admin" && (
                      <form action={impersonateUser.bind(null, user.id)}>
                        <button
                          type="submit"
                          className="rounded-lg bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white hover:from-violet-400 hover:to-fuchsia-400"
                        >
                          Logga in som
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {users.length === 0 && <p className="px-4 py-8 text-center text-sm text-zinc-400">Inga kunder hittades.</p>}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl">
      <dt className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
