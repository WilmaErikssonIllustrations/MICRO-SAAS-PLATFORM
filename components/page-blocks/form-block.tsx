"use client";

import { type CSSProperties, type FormEvent, type ReactNode, useState } from "react";
import { submitForm } from "@/actions/forms";
import { getContrastText } from "@/lib/color";
import { fontFamily } from "@/lib/page/fonts";
import type { FormField } from "@/lib/page/form";

// The Formulär block: a form the site's owner builds in the editor, whose
// answers are stored for them (actions/forms.ts, dashboard "Formulärsvar").
// A client component, for sending without a page load and showing errors.

const ALIGN = { left: "mr-auto", center: "mx-auto", right: "ml-auto" } as const;
const WIDTH = { narrow: "max-w-md", wide: "max-w-2xl" } as const;

export type FormBlockProps = {
  formName: string;
  fields: FormField[];
  /** Inline-editable in the editor, so a node there; a string on the site. */
  submitLabel: ReactNode;
  successMessage: string;
  buttonColor: string;
  buttonTextColor: string;
  font: string;
  align: keyof typeof ALIGN;
  width: keyof typeof WIDTH;
};

type Status = { kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string };

export function FormBlock({
  formName,
  fields,
  submitLabel,
  successMessage,
  buttonColor,
  buttonTextColor,
  font,
  align,
  width,
  siteId,
  formId,
  editing,
}: FormBlockProps & {
  /** Where answers go: the published website and this block's id. */
  siteId?: string;
  formId: string;
  /** In the editor: nothing can be typed or sent. */
  editing: boolean;
}) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const accent = buttonColor || "#18181b";
  const buttonStyle: CSSProperties = { background: accent, color: buttonTextColor || getContrastText(accent) };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing || !siteId || status.kind === "sending") return;
    const form = new FormData(event.currentTarget);
    const values: Record<string, string | boolean> = {};
    for (const field of fields) {
      values[field.id] = field.type === "checkbox" ? form.get(field.id) === "on" : String(form.get(field.id) ?? "");
    }
    setStatus({ kind: "sending" });
    const result = await submitForm({
      siteId,
      formId,
      values,
      // Filled in only by bots (the field is hidden from people).
      trap: String(form.get("company_website") ?? ""),
    }).catch(() => ({ ok: false as const, message: "Kunde inte skicka. Försök igen.", errors: {} }));
    if (result.ok) {
      setStatus({ kind: "sent" });
      setErrors({});
    } else {
      setErrors(result.errors ?? {});
      setStatus({ kind: "error", message: result.message });
    }
  }

  return (
    <div data-block className="px-6 py-8" style={{ fontFamily: fontFamily(font) }}>
      <div data-resize-box className={`w-full ${WIDTH[width] ?? WIDTH.narrow} ${ALIGN[align] ?? ALIGN.left}`}>
        {status.kind === "sent" ? (
          <p role="status" className="rounded-xl bg-green-50 px-4 py-6 text-center font-medium text-green-800">
            {successMessage || "Tack! Ditt svar är skickat."}
          </p>
        ) : (
          <form noValidate onSubmit={onSubmit} aria-label={formName || "Formulär"} className="grid gap-4 text-left">
            {fields.map((field) => (
              <FormInput key={field.id} field={field} error={errors[field.id]} editing={editing} />
            ))}
            {/* A trap for bots: hidden from people and screen readers. */}
            <input
              type="text"
              name="company_website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              className="absolute -left-[9999px] h-px w-px opacity-0"
            />
            {status.kind === "error" && (
              <p role="alert" className="text-sm text-red-600">
                {status.message}
              </p>
            )}
            <div>
              {editing ? (
                // A span in the editor: the text is edited in place, and a real
                // button would take the click.
                <span style={buttonStyle} className="inline-flex rounded-full px-8 py-3 font-semibold shadow-sm">
                  {submitLabel}
                </span>
              ) : (
                <button
                  type="submit"
                  disabled={status.kind === "sending"}
                  style={buttonStyle}
                  className="inline-flex rounded-full px-8 py-3 font-semibold shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
                >
                  {status.kind === "sending" ? "Skickar..." : submitLabel || "Skicka"}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function FormInput({ field, error, editing }: { field: FormField; error?: string; editing: boolean }) {
  const id = `form-${field.id}`;
  const common = {
    id,
    name: field.id,
    required: field.required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
    // In the editor the inputs are only a picture of the form.
    readOnly: editing || undefined,
    tabIndex: editing ? -1 : undefined,
  };
  const box =
    "w-full rounded-lg border bg-white px-3 py-2.5 text-base text-zinc-900 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 " +
    (error ? "border-red-500" : "border-zinc-300");
  const errorText = error && (
    <span id={`${id}-error`} className="text-sm text-red-600">
      {error}
    </span>
  );

  if (field.type === "checkbox") {
    return (
      <div className="grid gap-1">
        <label htmlFor={id} className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" {...common} disabled={editing} className="mt-0.5 size-4 accent-zinc-900" />
          <span>
            {field.label}
            {field.required && <Required />}
          </span>
        </label>
        {errorText}
      </div>
    );
  }

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {field.label}
        {field.required && <Required />}
      </label>
      {field.type === "textarea" ? (
        <textarea {...common} rows={5} className={box} />
      ) : (
        <input
          type={field.type}
          autoComplete={field.type === "email" ? "email" : field.type === "tel" ? "tel" : undefined}
          {...common}
          className={box}
        />
      )}
      {errorText}
    </div>
  );
}

function Required() {
  return (
    <span aria-hidden className="ml-0.5 text-red-600">
      *
    </span>
  );
}
