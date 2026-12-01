"use client";

import { useGetPuck } from "@puckeditor/core";
import { useState } from "react";
import type { PageData } from "@/lib/page/config";
import { PAGE_TEMPLATES, type PageTemplate, templateContent, templatePreview } from "@/lib/page/templates";

// The Mallar panel in the left rail: every page template with its picture.
// A template replaces the page's content, or is added below it. Ctrl+Z
// undoes either, like any other change.

export function TemplatesPanel() {
  const getPuck = useGetPuck();
  const [open, setOpen] = useState<PageTemplate | null>(null);

  function apply(template: PageTemplate, how: "replace" | "append") {
    const { content, root } = templateContent(template);
    getPuck().dispatch({
      type: "setData",
      data: (previous) => {
        const data = previous as PageData;
        return {
          content: how === "replace" ? content : [...data.content, ...content],
          // Replacing takes the template's fonts too; adding keeps the page's.
          root: how === "replace" ? { ...data.root, props: { ...data.root.props!, ...root } } : data.root,
        };
      },
    });
    getPuck().dispatch({ type: "setUi", ui: { itemSelector: null } });
    setOpen(null);
  }

  return (
    <div className="grid gap-3 p-3 text-zinc-900">
      <div>
        <h2 className="text-sm font-semibold">Mallar</h2>
        <p className="mt-0.5 text-xs text-zinc-500">Färdiga sidor att utgå från. Allt i dem går att ändra.</p>
      </div>
      {(Object.keys(PAGE_TEMPLATES) as PageTemplate[]).map((template) => {
        const { label, hint } = PAGE_TEMPLATES[template];
        const isOpen = open === template;
        return (
          <div
            key={template}
            className={`overflow-hidden rounded-xl border ${isOpen ? "border-violet-500" : "border-zinc-200"} bg-(--editor-surface)`}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : template)}
              className="block w-full text-left hover:bg-zinc-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small static preview from public/ */}
              <img src={templatePreview(template)} alt="" className="aspect-video w-full object-cover" />
              <span className="block px-3 pt-2 text-sm font-semibold">{label}</span>
              <span className="block px-3 pb-2.5 text-xs text-zinc-500">{hint}</span>
            </button>
            {isOpen && (
              <div className="grid gap-1.5 border-t border-zinc-200 p-2">
                <button
                  type="button"
                  onClick={() => apply(template, "replace")}
                  className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-700"
                >
                  Använd på den här sidan
                </button>
                <button
                  type="button"
                  onClick={() => apply(template, "append")}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium hover:bg-zinc-50"
                >
                  Lägg till längst ner
                </button>
                <p className="px-1 text-[11px] leading-snug text-zinc-500">
                  &quot;Använd&quot; ersätter sidans innehåll. Ångra med Ctrl+Z.
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
