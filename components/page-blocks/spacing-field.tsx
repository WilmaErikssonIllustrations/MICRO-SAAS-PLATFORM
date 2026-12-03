"use client";

import { FieldLabel } from "@puckeditor/core";
import { useState } from "react";
import {
  clampSpacing,
  DEFAULT_SPACING,
  isDefaultSpacing,
  SPACING_LABELS,
  SPACING_MAX,
  SPACING_STEP,
  type Spacing,
  type SpacingSide,
  withSpacingDefaults,
} from "@/lib/page/spacing";

// Space around a block (lib/page/spacing.ts), for people who don't know
// CSS: a small picture of the block with its space around it, and per
// side a slider and the exact number of pixels. Used in the side panel, the right-click
// menu and the toolbar. On the page itself the space above and below can
// also be dragged (app/dashboard/editor/resize-handles.tsx).

/** How thick a side's space is drawn in the picture. */
const drawn = (value: number) => (value ? Math.min(28, 6 + value / 8) : 0);

export function SpacingControls({
  value,
  onChange,
}: {
  value: Partial<Spacing> | undefined;
  onChange: (value: Spacing) => void;
}) {
  const spacing = withSpacingDefaults(value);
  // Left and right together, until someone wants them different.
  const [linked, setLinked] = useState(spacing.left === spacing.right);
  const set = (side: SpacingSide, next: number) => {
    const amount = clampSpacing(next);
    const patch: Partial<Spacing> = { [side]: amount };
    if (linked && (side === "left" || side === "right")) {
      patch.left = amount;
      patch.right = amount;
    }
    onChange({ ...spacing, ...patch });
  };

  return (
    <div className="grid w-72 max-w-full gap-3 p-1 text-sm text-zinc-800">
      <Picture spacing={spacing} />
      <SideRow side="top" value={spacing.top} onChange={(v) => set("top", v)} />
      <SideRow side="bottom" value={spacing.bottom} onChange={(v) => set("bottom", v)} />
      {linked ? (
        <SideRow side="left" label="Vänster & höger" value={spacing.left} onChange={(v) => set("left", v)} />
      ) : (
        <>
          <SideRow side="left" value={spacing.left} onChange={(v) => set("left", v)} />
          <SideRow side="right" value={spacing.right} onChange={(v) => set("right", v)} />
        </>
      )}
      <label className="flex items-center gap-2 text-zinc-600">
        <input
          type="checkbox"
          checked={linked}
          onChange={(event) => {
            setLinked(event.target.checked);
            // Linking makes both sides the same, starting from the left.
            if (event.target.checked && spacing.left !== spacing.right) {
              onChange({ ...spacing, right: spacing.left });
            }
          }}
          className="size-4 accent-violet-600"
        />
        Samma till vänster och höger
      </label>
      <p className="text-xs leading-snug text-zinc-500">
        Luft utanför blocket, som en marginal: ovanför och under mot blocken runt omkring, till vänster och höger mot sidans kant (bakgrunden följer med).
        Tips: markera blocket och dra i de lila handtagen för att ändra avståndet direkt på sidan.
      </p>
      <button
        type="button"
        disabled={isDefaultSpacing(spacing)}
        onClick={() => onChange(DEFAULT_SPACING)}
        className="justify-self-start rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium hover:bg-zinc-50 disabled:opacity-40"
      >
        Ta bort extra avstånd
      </button>
    </div>
  );
}

/** The block (gray) with its space (striped) around it, live. */
function Picture({ spacing }: { spacing: Spacing }) {
  const stripes = "repeating-linear-gradient(45deg, rgb(139 92 246 / 0.35) 0 4px, rgb(139 92 246 / 0.12) 4px 8px)";
  return (
    <div aria-hidden className="rounded-lg border border-dashed border-zinc-300 p-1">
      <div
        className="rounded-md transition-[padding] duration-150"
        style={{
          background: stripes,
          paddingTop: drawn(spacing.top),
          paddingBottom: drawn(spacing.bottom),
          paddingLeft: drawn(spacing.left),
          paddingRight: drawn(spacing.right),
        }}
      >
        <div className="flex h-12 items-center justify-center rounded bg-zinc-200 text-xs font-semibold text-zinc-600">
          Blocket
        </div>
      </div>
    </div>
  );
}

function SideRow({
  side,
  label = SPACING_LABELS[side],
  value,
  onChange,
}: {
  side: SpacingSide;
  label?: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const icon = { top: "↑", bottom: "↓", left: "←", right: "→" }[side];
  // Typed text is kept while it's being written (e.g. an empty field), and
  // only valid numbers are passed on.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div>
      <span className="font-medium">
        <span aria-hidden className="mr-1 text-violet-600">{icon}</span>
        {label}
      </span>
      {/* A slider for dragging, beside the exact number in pixels. */}
      <div className="mt-1 flex items-center gap-2">
        <input
          type="range"
          aria-label={label}
          min={0}
          max={SPACING_MAX}
          step={SPACING_STEP}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="min-w-0 flex-1 accent-violet-600"
        />
        <span className="flex shrink-0 items-center gap-1 text-zinc-500">
          <input
            type="number"
            aria-label={`${label} (px)`}
            min={0}
            max={SPACING_MAX}
            step={SPACING_STEP}
            value={typed ?? value}
            onChange={(event) => {
              setTyped(event.target.value);
              const number = Number(event.target.value);
              if (event.target.value !== "" && Number.isFinite(number)) onChange(number);
            }}
            onBlur={() => setTyped(null)}
            className="h-7 w-16 rounded-md border border-zinc-200 px-1.5 text-right text-zinc-800 tabular-nums focus:border-violet-500 focus:outline-none"
          />
          px
        </span>
      </div>
    </div>
  );
}

// Puck custom field wrapping the controls for the side panel.
export function SpacingField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Partial<Spacing> | undefined;
  onChange: (value: Spacing) => void;
}) {
  return (
    <FieldLabel label={label} el="div">
      <SpacingControls value={value} onChange={onChange} />
    </FieldLabel>
  );
}
