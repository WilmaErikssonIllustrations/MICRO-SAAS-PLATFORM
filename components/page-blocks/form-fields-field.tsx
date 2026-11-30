"use client";

import { type ReactNode, useState } from "react";
import {
  DEFAULT_FORM_FIELDS,
  FORM_FIELD_TYPES,
  type FormField,
  isFormFieldType,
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
          <div className="flex items-center gap-1">
            <LabelInput value={field.label} onSave={(label) => label && update(index, { label })} />
            <SmallButton label="Ta bort fältet" danger onClick={() => onChange(fields.filter((_, i) => i !== index))}>
              <path d="M6 6l12 12M18 6 6 18" />
            </SmallButton>
          </div>
          <div className="flex items-center gap-1">
            <select
              aria-label="Typ av fält"
              value={field.type}
              onChange={(event) => isFormFieldType(event.target.value) && update(index, { type: event.target.value })}
              className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200 bg-(--editor-surface,#fff) px-1.5 text-xs"
            >
              {Object.entries(FORM_FIELD_TYPES).map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>
            <label className="flex shrink-0 items-center gap-1 px-1 text-xs" title="Måste fyllas i">
              <input
                type="checkbox"
                checked={field.required}
                onChange={(event) => update(index, { required: event.target.checked })}
                className="accent-violet-600"
              />
              Krävs
            </label>
            <SmallButton label="Flytta upp" disabled={index === 0} onClick={() => move(index, index - 1)}>
              <path d="M12 19V5M6 11l6-6 6 6" />
            </SmallButton>
            <SmallButton label="Flytta ner" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}>
              <path d="M12 5v14M6 13l6 6 6-6" />
            </SmallButton>
          </div>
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
      className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200 bg-transparent px-2 text-sm focus:border-violet-500 focus:outline-none"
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
