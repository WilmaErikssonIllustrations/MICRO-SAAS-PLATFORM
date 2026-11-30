"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/current-user";
import { checkAnswers, sanitizeFormFields } from "@/lib/page/form";
import { prisma } from "@/lib/prisma";
import { getOrCreateUserWebsite, storedPage } from "@/lib/websites";

// Answers to the Formulär block on published sites, stored for the site's
// owner. Visitors aren't signed in, so everything they send is checked
// against the form as it was published.

export type SubmitFormResult =
  | { ok: true }
  | { ok: false; message: string; errors?: Record<string, string> };

/** Answers a website may receive per minute, to keep scripts from flooding it. */
const MAX_PER_MINUTE = 20;

type Block = { type: string; props: Record<string, unknown> };

/** The block with `id` in page content, also inside Grupp and Kolumner. */
function findBlock(content: unknown, id: string): Block | null {
  if (!Array.isArray(content)) return null;
  for (const item of content as Block[]) {
    if (!item || typeof item !== "object" || !item.props) continue;
    if (item.props.id === id) return item;
    for (const value of Object.values(item.props)) {
      const found = Array.isArray(value) ? findBlock(value, id) : null;
      if (found) return found;
    }
  }
  return null;
}

export async function submitForm(input: {
  siteId: unknown;
  formId: unknown;
  values: unknown;
  trap: unknown;
}): Promise<SubmitFormResult> {
  const notFound = { ok: false as const, message: "Formuläret finns inte längre. Ladda om sidan." };
  try {
    const { siteId, formId } = input;
    if (typeof siteId !== "string" || typeof formId !== "string" || siteId.length > 40 || formId.length > 100) {
      return notFound;
    }
    // Only bots fill in the hidden field: act as if it worked.
    if (typeof input.trap === "string" && input.trap !== "") return { ok: true };

    const website = await prisma.website.findFirst({
      where: { id: siteId, published: true },
      select: { id: true, pages: { select: { id: true, title: true, data: true } } },
    });
    if (!website) return notFound;

    // The form as published (not a draft), on whichever page has it.
    let found: { block: Block; page: { id: string; title: string } } | null = null;
    for (const page of website.pages) {
      const block = findBlock(storedPage(page.data)?.content, formId);
      if (block?.type === "Form") {
        found = { block, page };
        break;
      }
    }
    if (!found) return notFound;

    const recent = await prisma.formSubmission.count({
      where: { websiteId: website.id, createdAt: { gt: new Date(Date.now() - 60_000) } },
    });
    if (recent >= MAX_PER_MINUTE) return { ok: false, message: "Många skickar just nu. Försök igen om en minut." };

    const values = input.values && typeof input.values === "object" ? (input.values as Record<string, unknown>) : {};
    const checked = checkAnswers(sanitizeFormFields(found.block.props.fields), values);
    if (!checked.ok) return { ok: false, message: "Kontrollera fälten som är markerade.", errors: checked.errors };

    const formName = typeof found.block.props.formName === "string" ? found.block.props.formName : "";
    await prisma.formSubmission.create({
      data: {
        websiteId: website.id,
        formId,
        formName: formName.slice(0, 80) || "Formulär",
        pageId: found.page.id,
        pageTitle: found.page.title,
        data: checked.answers,
      },
    });
    return { ok: true };
  } catch (error) {
    console.error("Failed to store form answer", error);
    return { ok: false, message: "Kunde inte skicka. Försök igen." };
  }
}

/** Removes one answer from the signed-in user's website. */
export async function deleteSubmission(id: string): Promise<void> {
  const user = await requireUser();
  const website = await getOrCreateUserWebsite(user);
  await prisma.formSubmission.deleteMany({ where: { id: String(id), websiteId: website.id } });
  refresh();
}
