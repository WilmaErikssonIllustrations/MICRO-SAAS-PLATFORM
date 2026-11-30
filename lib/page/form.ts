// The Formulär block's fields, shared by the editor, the published site,
// lib/page/sanitize.ts and the action that stores answers (actions/forms.ts).

export const FORM_FIELD_TYPES = {
  text: "Kort text",
  email: "E-post",
  tel: "Telefon",
  textarea: "Långt svar",
  checkbox: "Kryssruta",
} as const;

export type FormFieldType = keyof typeof FORM_FIELD_TYPES;

export type FormField = {
  /** Stable within the form, so answers stay with their field when it is renamed. */
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
};

export const MAX_FORM_FIELDS = 20;
const MAX_LABEL = 80;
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
    const { id, label, type, required } = (entry ?? {}) as Partial<Record<keyof FormField, unknown>>;
    if (!isFormFieldType(type)) continue;
    const cleanId = typeof id === "string" && FIELD_ID.test(id) && !fields.some((f) => f.id === id) ? id : newFormFieldId(fields);
    const cleanLabel = typeof label === "string" ? label.trim().slice(0, MAX_LABEL) : "";
    fields.push({ id: cleanId, label: cleanLabel || FORM_FIELD_TYPES[type], type, required: required === true });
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
    const max = field.type === "textarea" ? MAX_ANSWER.long : MAX_ANSWER.short;
    const value = typeof raw === "string" ? raw.trim().slice(0, max) : "";
    if (field.required && !value) errors[field.id] = "Fyll i det här fältet.";
    else if (value && field.type === "email" && !EMAIL.test(value)) errors[field.id] = "Skriv en giltig e-postadress.";
    answers.push({ label: field.label, value });
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, answers };
}
