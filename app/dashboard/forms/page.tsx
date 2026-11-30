import type { Metadata } from "next";
import { Suspense } from "react";
import { AuroraBackdrop, BrandLink } from "@/components/aurora-backdrop";
import { requireUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { getOrCreateUserWebsite } from "@/lib/websites";
import { FormAnswers } from "../_components/form-answers";

export const metadata: Metadata = { title: "Formulärsvar – Website Builder" };

/** Answers shown on this page; older ones stay stored. */
const LIMIT = 500;

export default function FormsPage() {
  return (
    <div className="relative isolate flex-1 bg-zinc-950 text-white scheme-dark">
      <AuroraBackdrop />
      <header className="border-b border-white/10 bg-zinc-950/40 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-4">
          <BrandLink />
          <a href="/dashboard" className="text-sm font-medium text-zinc-300 hover:text-white">
            ← Tillbaka
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 pt-10 pb-16">
        <h1 className="text-3xl font-bold tracking-tight">Formulärsvar</h1>
        <p className="mt-2 text-zinc-400">Det besökare har skickat med formulären på din webbplats, nyast först.</p>
        <div className="mt-8">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-white/5" />}>
            <AllAnswers />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function AllAnswers() {
  const user = await requireUser();
  const website = await getOrCreateUserWebsite(user);
  const submissions = await prisma.formSubmission.findMany({
    where: { websiteId: website.id },
    orderBy: { createdAt: "desc" },
    take: LIMIT,
  });
  return <FormAnswers submissions={submissions} />;
}
