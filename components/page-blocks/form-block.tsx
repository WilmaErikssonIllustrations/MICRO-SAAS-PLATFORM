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
  onEditField,
  registerEditable,
}: FormBlockProps & {
  /** Where answers go: the published website and this block's id. */
  siteId?: string;
  formId: string;
  /** In the editor: nothing can be typed or sent. */
  editing: boolean;
  /** In the editor: change a field's label or hint, typed on the page. */
  onEditField?: (index: number, patch: Partial<FormField>) => void;
  /** In the editor: lets a text on the page take clicks and typing (see form-block-editor.tsx). */
  registerEditable?: RegisterEditable;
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
            {fields.map((field, index) => (
              <FormInput
                key={field.id}
                field={field}
                error={errors[field.id]}
                editing={editing}
                onEdit={onEditField && ((patch) => onEditField(index, patch))}
                register={registerEditable}
              />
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

type EditField = (patch: Partial<FormField>) => void;
/** A ref callback; the cleanup it returns runs when the element goes away. */
export type RegisterEditable = (element: HTMLElement | null) => void | (() => void);

function FormInput({
  field,
  error,
  editing,
  onEdit,
  register,
}: {
  field: FormField;
  error?: string;
  editing: boolean;
  /** In the editor: the field's texts are edited right on the page. */
  onEdit?: EditField;
  register?: RegisterEditable;
}) {
  const id = `form-${field.id}`;
  const box =
    "w-full rounded-lg border bg-white px-3 py-2.5 text-base text-zinc-900 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 " +
    (error ? "border-red-500" : "border-zinc-300");
  const errorText = error && (
    <span id={`${id}-error`} className="text-sm text-red-600">
      {error}
    </span>
  );
  const label = onEdit ? (
    <InlineText value={field.label} hint="Fältets namn" register={register} onSave={(text) => text && onEdit({ label: text })} />
  ) : (
    field.label
  );

  if (field.type === "checkbox") {
    return (
      <div className="grid gap-1">
        <label htmlFor={id} className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            id={id}
            name={field.id}
            required={field.required}
            disabled={editing}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="mt-0.5 size-4 accent-zinc-900"
          />
          <span>
            {label}
            {field.required && <Required />}
          </span>
        </label>
        {errorText}
      </div>
    );
  }

  // In the editor the field is a picture of itself, with its hint editable in it.
  const control = onEdit ? (
    <div className={`${box} flex min-h-11 items-start justify-between gap-2 ${field.type === "textarea" ? "min-h-32" : ""}`}>
      <InlineText
        value={field.placeholder ?? ""}
        hint={field.type === "select" ? "Välj..." : "Klicka för att skriva en hjälptext"}
        muted
        register={register}
        onSave={(text) => onEdit({ placeholder: text })}
      />
      {field.type === "select" && <Chevron />}
    </div>
  ) : field.type === "select" ? (
    <select
      id={id}
      name={field.id}
      required={field.required}
      defaultValue=""
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      className={box}
    >
      <option value="" disabled={field.required}>
        {field.placeholder || "Välj..."}
      </option>
      {(field.options ?? []).map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  ) : field.type === "textarea" ? (
    <textarea
      id={id}
      name={field.id}
      required={field.required}
      placeholder={field.placeholder}
      readOnly={editing || undefined}
      tabIndex={editing ? -1 : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      rows={5}
      className={box}
    />
  ) : (
    <input
      type={field.type}
      id={id}
      name={field.id}
      required={field.required}
      placeholder={field.placeholder}
      readOnly={editing || undefined}
      tabIndex={editing ? -1 : undefined}
      autoComplete={field.type === "email" ? "email" : field.type === "tel" ? "tel" : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      className={box}
    />
  );

  return (
    <div className="grid gap-1.5">
      {/* A label can't hold an editable text (a click would go to the field). */}
      {onEdit ? (
        <span className="text-sm font-medium">
          {label}
          {field.required && <Required />}
        </span>
      ) : (
        <label htmlFor={id} className="text-sm font-medium">
          {label}
          {field.required && <Required />}
        </label>
      )}
      {control}
      {errorText}
    </div>
  );
}

/**
 * A text edited in place in the editor: click, type, and Enter or clicking
 * elsewhere saves; Esc puts it back. `hint` shows while it is empty.
 */
function InlineText({
  value,
  hint,
  muted,
  register,
  onSave,
}: {
  value: string;
  hint: string;
  muted?: boolean;
  register?: RegisterEditable;
  onSave: (text: string) => void;
}) {
  return (
    <span
      ref={register}
      // Keyed by the value, so a change from the menu shows here too.
      key={value}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={hint}
      data-hint={hint}
      spellCheck={false}
      onBlur={(event) => {
        const text = (event.currentTarget.textContent ?? "").replace(/\s+/g, " ").trim();
        if (text !== value) onSave(text);
        // An emptied text shows its hint again.
        if (!text) event.currentTarget.textContent = "";
      }}
      // Keys are the text's own, not the editor's shortcuts.
      onKeyUp={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.currentTarget.textContent = value;
          event.currentTarget.blur();
        }
      }}
      className={`min-w-8 cursor-text rounded-sm outline-none focus:ring-2 focus:ring-violet-500/40 empty:before:pointer-events-none empty:before:text-zinc-400 empty:before:content-[attr(data-hint)] ${
        muted ? "text-zinc-400" : ""
      }`}
    >
      {value}
    </span>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0 text-zinc-500" aria-hidden>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function Required() {
  return (
    <span aria-hidden className="ml-0.5 text-red-600">
      *
    </span>
  );
}
