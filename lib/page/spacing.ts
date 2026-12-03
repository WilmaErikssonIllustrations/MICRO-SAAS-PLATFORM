import type { CSSProperties } from "react";

// Extra space around a block, picked without any CSS knowledge: a slider or
// pixels in the menu, or by dragging the handles on the page.
//   top / bottom - space above and below the block, outside its
//                  background, added to the block's normal spacing
//   left / right - moves the block's content in from its edges
// Applied by the anchor every block is rendered in (lib/page/config.tsx).

export const SPACING_SIDES = ["top", "bottom", "left", "right"] as const;
export type SpacingSide = (typeof SPACING_SIDES)[number];
export type Spacing = Record<SpacingSide, number>;

export const DEFAULT_SPACING: Spacing = { top: 0, bottom: 0, left: 0, right: 0 };

export const SPACING_MAX = 400;
export const SPACING_STEP = 4;

export const SPACING_LABELS: Record<SpacingSide, string> = {
  top: "Ovanför",
  bottom: "Under",
  left: "Vänster",
  right: "Höger",
};

export const clampSpacing = (value: number) =>
  Math.round(Math.min(SPACING_MAX, Math.max(0, value)) / SPACING_STEP) * SPACING_STEP;

export const withSpacingDefaults = (value: Partial<Spacing> | undefined): Spacing => ({ ...DEFAULT_SPACING, ...value });

export const isDefaultSpacing = (value: Partial<Spacing> | undefined) => {
  const spacing = withSpacingDefaults(value);
  return SPACING_SIDES.every((side) => spacing[side] === 0);
};

/** Keeps only the four sides, as whole steps within range. */
export function sanitizeSpacing(value: unknown): Spacing {
  const input = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const spacing = { ...DEFAULT_SPACING };
  for (const side of SPACING_SIDES) {
    const number = input[side];
    if (typeof number === "number" && Number.isFinite(number)) spacing[side] = clampSpacing(number);
  }
  return spacing;
}

/**
 * Style for the block's anchor: padding for above/below (so it never
 * merges with the next block's space, and stays outside the background),
 * and variables for left/right, used by SPACING_CSS.
 */
export function spacingStyle(value: Partial<Spacing> | undefined): CSSProperties | undefined {
  if (isDefaultSpacing(value)) return undefined;
  const { top, bottom, left, right } = withSpacingDefaults(value);
  return {
    paddingTop: top || undefined,
    paddingBottom: bottom || undefined,
    ...(left && { "--space-left": `${left}px` }),
    ...(right && { "--space-right": `${right}px` }),
  } as CSSProperties;
}

/**
 * Left/right space moves a block's content inward: a transparent border
 * on its content element (`data-block`, or `data-indent` for the Hero and
 * Grupp), which adds to the element's own padding whatever it is. Each
 * anchor resets the variables, so a Grupp's space isn't added again to
 * the blocks inside it. On phones the space is at most 24px, so the
 * content keeps room.
 */
export const SPACING_CSS = [
  ".site-root [data-anchor]{--space-left:0px;--space-right:0px}",
  ".site-root :is([data-block],[data-indent]){border-left:var(--space-left) solid transparent;border-right:var(--space-right) solid transparent}",
  "@media (max-width:640px){.site-root :is([data-block],[data-indent]){border-left-width:min(var(--space-left),24px);border-right-width:min(var(--space-right),24px)}}",
].join("\n");

/** Short summary for menus, e.g. "↑40 ↓16". */
export function spacingSummary(value: Partial<Spacing> | undefined) {
  if (isDefaultSpacing(value)) return "Standard";
  const { top, bottom, left, right } = withSpacingDefaults(value);
  const parts = [];
  if (top) parts.push(`↑${top}`);
  if (bottom) parts.push(`↓${bottom}`);
  if (left && left === right) parts.push(`↔${left}`);
  else {
    if (left) parts.push(`←${left}`);
    if (right) parts.push(`→${right}`);
  }
  return parts.join(" ");
}

/**
 * A part's own space (Avstånd), as margins added to the space it has by
 * design above it (`baseTop`, px). Nothing set leaves the design alone.
 * Used for parts of blocks: the Hero's title, a form's fields and button.
 */
export function partSpacingStyle(spacing: Partial<Spacing> | undefined, baseTop: number): CSSProperties {
  if (!spacing) return {};
  const { top, bottom, left, right } = withSpacingDefaults(spacing);
  if (!top && !bottom && !left && !right) return {};
  return {
    marginTop: baseTop + top,
    marginBottom: bottom || undefined,
    marginLeft: left || undefined,
    marginRight: right || undefined,
  };
}
