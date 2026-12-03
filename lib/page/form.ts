// The Formulär block's fields, shared by the editor, the published site,
// lib/page/sanitize.ts and the action that stores answers (actions/forms.ts).

import { isDefaultSpacing, sanitizeSpacing, type Spacing } from "./spacing";

export const FORM_FIELD_TYPES = {
  text: "Kort text",
  email: "E-post",
  tel: "Telefon",
  textarea: "Långt svar",
  checkbox: "Kryssruta",
  select: "Rullgardinsmeny",
} as const;

export type FormFieldType = keyof typeof FORM_FIELD_TYPES;

export type FormField = {
  /** Stable within the form, so answers stay with their field when it is renamed. */
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  /** Hint shown in an empty field (or as the dropdown's first line); may be "". */
  placeholder?: string;
  /** The choices of a dropdown (type "select"). */
  options?: string[];
  /** Set with the handles on the page: the field's width and its box's height (px), and the space around it. */
  width?: number;
  height?: number;
  spacing?: Spacing;
};

/** Limits for a field's size set with the handles (px). */
export const FIELD_SIZE = { maxWidth: 1600, minHeight: 32, maxHeight: 600 } as const;

/** A whole number of px within [min, max], or undefined (automatic). */
function sizeOrNone(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(Math.min(max, Math.max(min, value))) : undefined;
}

export const MAX_FORM_FIELDS = 20;
const MAX_LABEL = 80;
const MAX_PLACEHOLDER = 120;
const MAX_OPTIONS = 30;
const MAX_OPTION = 80;

/** A new dropdown's choices. */
export const DEFAULT_SELECT_OPTIONS = ["Alternativ 1", "Alternativ 2", "Alternativ 3"];

/** A dropdown's choices: short, unique and not empty. */
export function sanitizeOptions(value: unknown): string[] {
  const options: string[] = [];
  if (Array.isArray(value)) {
    for (const entry of value) {
      const option = typeof entry === "string" ? entry.trim().slice(0, MAX_OPTION) : "";
      if (option && !options.includes(option)) options.push(option);
      if (options.length === MAX_OPTIONS) break;
    }
  }
  return options.length > 0 ? options : DEFAULT_SELECT_OPTIONS;
}
/** Longest answer kept, per field type. */
export const MAX_ANSWER = { short: 300, long: 5_000 } as const;

export const DEFAULT_FORM_FIELDS: FormField[] = [
  { id: "namn", label: "Namn", type: "text", required: true },
  { id: "e-post", label: "E-post", type: "email", required: true },
  { id: "meddelande", label: "Meddelande", type: "textarea", required: false },
];

const FIELD_ID = /^[a-z0-9-]{1,40}$/;

export const isFormFieldType = (value: unknown): value is FormFieldType =>
  typeof value === "string" && Object.hasOwn(FORM_FIELD_TYPES, value);

/** A new field id that isn't used in `fields`. */
export function newFormFieldId(fields: FormField[]) {
  const taken = new Set(fields.map((field) => field.id));
  for (let n = fields.length + 1; ; n++) if (!taken.has(`falt-${n}`)) return `falt-${n}`;
}

/** Fields from the browser: known types, short labels, unique ids. */
export function sanitizeFormFields(value: unknown): FormField[] {
  if (!Array.isArray(value)) return DEFAULT_FORM_FIELDS;
  const fields: FormField[] = [];
  for (const entry of value.slice(0, MAX_FORM_FIELDS)) {
    const { id, label, type, required, placeholder, options, width, height, spacing } = (entry ?? {}) as Partial<Record<keyof FormField, unknown>>;
    if (!isFormFieldType(type)) continue;
    const cleanId = typeof id === "string" && FIELD_ID.test(id) && !fields.some((f) => f.id === id) ? id : newFormFieldId(fields);
    const cleanLabel = typeof label === "string" ? label.trim().slice(0, MAX_LABEL) : "";
    const field: FormField = { id: cleanId, label: cleanLabel || FORM_FIELD_TYPES[type], type, required: required === true };
    if (typeof placeholder === "string" && placeholder.trim() && type !== "checkbox") {
      field.placeholder = placeholder.trim().slice(0, MAX_PLACEHOLDER);
    }
    if (type === "select") field.options = sanitizeOptions(options);
    const cleanWidth = sizeOrNone(width, 40, FIELD_SIZE.maxWidth);
    if (cleanWidth) field.width = cleanWidth;
    const cleanHeight = type === "checkbox" ? undefined : sizeOrNone(height, FIELD_SIZE.minHeight, FIELD_SIZE.maxHeight);
    if (cleanHeight) field.height = cleanHeight;
    if (spacing !== undefined && !isDefaultSpacing(spacing as Partial<Spacing>)) field.spacing = sanitizeSpacing(spacing);
    fields.push(field);
  }
  return fields;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One stored answer: the field's label at the time, and what was written. */
export type FormAnswer = { label: string; value: string };

/**
 * Checks what a visitor sent against the form's fields: the answers to
 * store, or an error message per field id.
 */
export function checkAnswers(
  fields: FormField[],
  values: Record<string, unknown>,
): { ok: true; answers: FormAnswer[] } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const answers: FormAnswer[] = [];
  for (const field of fields) {
    const raw = values[field.id];
    if (field.type === "checkbox") {
      const checked = raw === true || raw === "on";
      if (field.required && !checked) errors[field.id] = "Kryssa i rutan.";
      answers.push({ label: field.label, value: checked ? "Ja" : "Nej" });
      continue;
    }
    if (field.type === "select") {
      // Only one of the form's own choices counts as an answer.
      const choice = typeof raw === "string" && (field.options ?? []).includes(raw) ? raw : "";
      if (field.required && !choice) errors[field.id] = "Välj ett alternativ.";
      answers.push({ label: field.label, value: choice });
      continue;
    }
    const max = field.type === "textarea" ? MAX_ANSWER.long : MAX_ANSWER.short;
    const value = typeof raw === "string" ? raw.trim().slice(0, max) : "";
    if (field.required && !value) errors[field.id] = "Fyll i det här fältet.";
    else if (value && field.type === "email" && !EMAIL.test(value)) errors[field.id] = "Skriv en giltig e-postadress.";
    answers.push({ label: field.label, value });
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, answers };
}

/** A form field as a part of its block, in `data-part` (see form-block.tsx): "field:<id>". */
export const FORM_FIELD_PART = "field:";
