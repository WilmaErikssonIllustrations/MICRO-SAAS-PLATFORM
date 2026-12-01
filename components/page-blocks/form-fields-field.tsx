"use client";

import { type ReactNode, useState } from "react";
import {
  DEFAULT_FORM_FIELDS,
  DEFAULT_SELECT_OPTIONS,
  FORM_FIELD_TYPES,
  type FormField,
  type FormFieldType,
  MAX_FORM_FIELDS,
  newFormFieldId,
} from "@/lib/page/form";

// The Formulär block's fields: add, rename, change type, make required,
// reorder and remove. Used in the editor's menus and toolbar dropdown
// (canvas-context-menu.tsx) and in Puck's own field panel.

export function FormFieldsControls({
  value,
  onChange,
}: {
  value: FormField[] | undefined;
  onChange: (fields: FormField[]) => void;
}) {
  const fields = Array.isArray(value) ? value : DEFAULT_FORM_FIELDS;
  const update = (index: number, patch: Partial<FormField>) =>
    onChange(fields.map((field, i) => (i === index ? { ...field, ...patch } : field)));
  const move = (index: number, to: number) => {
    const next = [...fields];
    const [field] = next.splice(index, 1);
    next.splice(to, 0, field);
    onChange(next);
  };

  return (
    <div className="grid gap-2 p-1 text-sm">
      {fields.map((field, index) => (
        <div key={field.id} className="grid gap-1.5 rounded-lg border border-zinc-200 p-2">
          <div className="flex items-center gap-0.5">
            {/* Keyed by the label, so a name edited on the page itself shows here too. */}
            <LabelInput key={field.label} value={field.label} onSave={(label) => label && update(index, { label })} />
            <SmallButton label="Flytta upp" disabled={index === 0} onClick={() => move(index, index - 1)}>
              <path d="M12 19V5M6 11l6-6 6 6" />
            </SmallButton>
            <SmallButton label="Flytta ner" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}>
              <path d="M12 5v14M6 13l6 6 6-6" />
            </SmallButton>
            <SmallButton label="Ta bort fältet" danger onClick={() => onChange(fields.filter((_, i) => i !== index))}>
              <path d="M6 6l12 12M18 6 6 18" />
            </SmallButton>
          </div>
          <div className="flex items-center gap-0.5">
            {/* The field's type as icons; the name is the tooltip. */}
            <div role="radiogroup" aria-label="Typ av fält" className="flex flex-1 gap-0.5">
              {(Object.keys(FORM_FIELD_TYPES) as FormFieldType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={field.type === type}
                  aria-label={FORM_FIELD_TYPES[type]}
                  title={FORM_FIELD_TYPES[type]}
                  onClick={() =>
                    update(index, type === "select" && !field.options ? { type, options: DEFAULT_SELECT_OPTIONS } : { type })
                  }
                  className={`flex size-7 items-center justify-center rounded-md ${
                    field.type === type ? "bg-violet-100 text-violet-900" : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    {TYPE_ICONS[type]}
                  </svg>
                </button>
              ))}
            </div>
            {/* Required: an asterisk, as on the form itself. */}
            <button
              type="button"
              aria-pressed={field.required}
              aria-label="Måste fyllas i"
              title={field.required ? "Måste fyllas i (klicka för valfritt)" : "Valfritt (klicka för att kräva svar)"}
              onClick={() => update(index, { required: !field.required })}
              className={`flex size-7 shrink-0 items-center justify-center rounded-md text-lg leading-none font-bold ${
                field.required ? "bg-red-50 text-red-600" : "text-zinc-400 hover:bg-zinc-100"
              }`}
            >
              *
            </button>
          </div>
          {field.type === "select" && (
            <OptionsInput
              key={(field.options ?? []).join("\n")}
              value={field.options ?? DEFAULT_SELECT_OPTIONS}
              onSave={(options) => update(index, { options })}
            />
          )}
        </div>
      ))}
      <button
        type="button"
        disabled={fields.length >= MAX_FORM_FIELDS}
        onClick={() =>
          onChange([...fields, { id: newFormFieldId(fields), label: "Nytt fält", type: "text", required: false }])
        }
        className="h-8 rounded-lg bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
      >
        Lägg till fält
      </button>
    </div>
  );
}

const TYPE_ICONS: Record<FormFieldType, ReactNode> = {
  // A short line of text.
  text: <path d="M4 7V5h16v2M12 5v14M9 19h6" />,
  // An envelope.
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  // A phone.
  tel: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  // Several lines.
  textarea: <path d="M4 6h16M4 10h16M4 14h16M4 18h10" />,
  // A ticked box.
  checkbox: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  // A box with a chevron: a dropdown.
  select: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="m13 11 2.5 2.5L18 11" />
    </>
  ),
};

/** A dropdown's choices, one per line; saved when leaving the box. */
function OptionsInput({ value, onSave }: { value: string[]; onSave: (options: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <label className="grid gap-1 text-xs text-zinc-500">
      Alternativ (ett per rad)
      <textarea
        value={text}
        rows={Math.min(8, Math.max(3, value.length + 1))}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const options = text.split("\n").map((line) => line.trim()).filter(Boolean);
          if (options.length > 0 && options.join("\n") !== value.join("\n")) onSave(options);
        }}
        className="w-full rounded-md border border-zinc-200 bg-transparent px-2 py-1 text-sm text-zinc-800 focus:border-violet-500 focus:outline-none"
      />
    </label>
  );
}

/** A field's name; saved on Enter or when leaving the box (not per key, to keep undo tidy). */
function LabelInput({ value, onSave }: { value: string; onSave: (label: string) => void }) {
  const [text, setText] = useState(value);
  const save = () => {
    if (text.trim() !== value) onSave(text.trim());
  };
  return (
    <input
      aria-label="Fältets namn"
      value={text}
      maxLength={80}
      onChange={(event) => setText(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          save();
        }
      }}
      className="h-8 w-0 min-w-0 flex-1 rounded-md border border-zinc-200 bg-transparent px-2 text-sm focus:border-violet-500 focus:outline-none"
    />
  );
}

function SmallButton({
  label,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex size-7 shrink-0 items-center justify-center rounded-md disabled:opacity-30 ${
        danger ? "text-red-600 hover:bg-red-50" : "text-zinc-600 hover:bg-zinc-100"
      }`}
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

/** Puck's field panel version, with a heading like the other custom fields. */
export function FormFieldsField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: FormField[] | undefined;
  onChange: (fields: FormField[]) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <FormFieldsControls value={value} onChange={onChange} />
    </div>
  );
}
