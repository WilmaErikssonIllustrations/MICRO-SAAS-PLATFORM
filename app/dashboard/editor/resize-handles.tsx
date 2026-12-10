"use client";

import { createUsePuck, useGetPuck } from "@puckeditor/core";
import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { columnFractions, type ColumnsRatio } from "@/components/page-blocks/blocks";
import { SIZE_ICON, SPACE_ICON, TEXT_SIZE_ICON } from "@/components/page-blocks/editor-icons";
import { updateBlockProps } from "@/components/page-blocks/update-block";
import { withBoxDefaults } from "@/lib/page/box";
import type { PageConfig } from "@/lib/page/config";
import { FIELD_SIZE, FORM_FIELD_PART, type FormField } from "@/lib/page/form";
import { TYPOGRAPHY_RANGES, type Typography, withTypographyDefaults } from "@/lib/page/typography";
import { clampSpacing, type Spacing, type SpacingSide, withSpacingDefaults } from "@/lib/page/spacing";
import { useActivePart } from "./active-part";

const usePuck = createUsePuck<PageConfig>();

// Canva-style handles on the selected block, inside the preview iframe:
//
//   Avstånd (outlined badges, SPACE_ICON, one on each side) - the space
//     around the block (lib/page/spacing.ts). Drag away from the block for
//     more space.
//   Storlek (one filled badge, SIZE_ICON, at the top right corner) - the
//     size of the block itself, scaled as a whole (keeping its shape):
//     out for bigger, in for smaller. What that is depends on the block:
//       image  - Bild: its width, keeping its shape
//       spacer - Mellanrum: its height, its box's width
//       hero   - Hero: its height; it is always full width
//       button - Knapp: the button itself, its width and height
//       box    - every other block (Rubrik and Text too): the box it is
//                drawn in (bgBox), its width and minimum height
//   Textstorlek (a filled badge, TEXT_SIZE_ICON, at the text's bottom
//     right corner) - on anything with a Textstil (Rubrik, Text, Knapp,
//     the Hero's title, subtitle and button): only the text size, out
//     (right or down) for bigger, in for smaller.
//
// The badges sit just outside the element, and a space badge that would
// cover another badge (on a small element) moves further out.
//
// A clicked part of a block (the Hero's title, subtitle or button, a
// form's button, see active-part.ts) gets the handles instead: its own
// width (and a button's height), and its own space (props `<part>Width`,
// `<part>Height`, `<part>Spacing`). A form's field ("field:<id>") keeps
// these on the field itself; its height is its input box's.
// Kolumner also gets a grip on each divider for the columns' widths. An
// element in a column can be made wider than the column: the column then
// widens with it, taking the room from the other columns (growColumn).
// Blocks mark elements for this: `data-anchor` (holds the space, see
// lib/page/config.tsx), `data-resize-box` (the content), `data-box` (the
// background box) and `data-resize-height` (the Hero's height).

type SizeKind = "image" | "spacer" | "hero" | "button" | "box";

const SIZE_KINDS: Partial<Record<string, SizeKind>> = {
  Image: "image",
  Spacer: "spacer",
  Hero: "hero",
  Button: "button",
};

/** What a drag changes: the whole block, or one part of it (e.g. the Hero's "cta"). */
type Target = { sizeKind: SizeKind; part: PartModel | null };

type PartSize = { width?: number; height?: number; spacing?: Spacing };

/** A clicked part's own settings, and the block props that change them. */
type PartModel = {
  name: string;
  spacing: Partial<Spacing> | undefined;
  /** Whether it has a height to drag (buttons, a field's box), or only a width. */
  hasHeight: boolean;
  /** Height limits, px. */
  minHeight: number;
  maxHeight: number;
  /** The block props for a change, from the block's props as they are (`props`). */
  patch: (props: Record<string, unknown>, change: PartSize) => Record<string, unknown>;
};

const BUTTON_PARTS = new Set(["cta", "submit"]);

function partModel(props: Record<string, unknown>, part: string, fields: object | undefined): PartModel | null {
  if (part.startsWith(FORM_FIELD_PART)) {
    const list = Array.isArray(props.fields) ? (props.fields as FormField[]) : [];
    const field = list.find((f) => f.id === part.slice(FORM_FIELD_PART.length));
    if (!field) return null;
    return {
      name: part,
      spacing: field.spacing,
      hasHeight: field.type !== "checkbox",
      minHeight: FIELD_SIZE.minHeight,
      maxHeight: FIELD_SIZE.maxHeight,
      patch: (current, change) => {
        const fields = Array.isArray(current.fields) ? (current.fields as FormField[]) : list;
        return { fields: fields.map((f) => (f.id === field.id ? { ...f, ...change } : f)) };
      },
    };
  }
  if (!fields || !Object.hasOwn(fields, `${part}Spacing`)) return null;
  return {
    name: part,
    spacing: props[`${part}Spacing`] as Partial<Spacing> | undefined,
    hasHeight: BUTTON_PARTS.has(part),
    minHeight: 24,
    maxHeight: 200,
    patch: (_current, { width, height, spacing }) => ({
      ...(width !== undefined && { [`${part}Width`]: width }),
      ...(height !== undefined && { [`${part}Height`]: height }),
      ...(spacing !== undefined && { [`${part}Spacing`]: spacing }),
    }),
  };
}

type Edge = "top" | "bottom" | "left" | "right";

/** A rectangle in document coordinates, and the width available to it. */
type Rect = { left: number; top: number; width: number; height: number; room: number };

type Box = {
  id: string;
  /** Holds the block's space (Avstånd). */
  anchor: Rect;
  /** What the size badges resize. */
  size: Rect;
  /** The Hero's height setting (data-resize-height). */
  heightProp: { prop: string; unitProp: string } | null;
  /** Column dividers (x positions), for Kolumner. */
  dividers: number[];
  /** The preview's screen height, for sizes in % of it. */
  screenHeight: number;
  /** A part: whether it sits centered (so it grows on both sides), and its input box's height (form fields). */
  centered: boolean;
  controlHeight: number | null;
  /** The Kolumner column the block is in, when side by side; `size.room` then includes what it can grow by. */
  column: ColumnInfo | null;
  /** The text the Textstorlek badge scales (null without one), and whether it is centered (grows on both sides). */
  text: Rect | null;
  textCentered: boolean;
};

type ColumnInfo = {
  /** The Kolumner block, and which of its columns. */
  id: string;
  index: number;
  count: number;
  /** The column's width now, and the room for its columns (without the gaps), px. */
  width: number;
  available: number;
  /** The element's room inside the column as it is now. */
  ownRoom: number;
};

type DragResult = {
  patch: Record<string, unknown>;
  readout: string;
  /** The element's new width (px), when the drag changes it: a column it is in grows to fit it. */
  width?: number;
};

type Handle =
  | { kind: "space"; side: SpacingSide }
  | { kind: "size" }
  | { kind: "text"; prop: string }
  | { kind: "divider"; index: number };

const MIN_COLUMN_PERCENT = 10;
/** A badge's size, px. */
const BADGE = 18;
/** How far a badge's center stays from the page's edges (half a badge, and a little). */
const BADGE_MARGIN = 11;
/** How far a corner badge's center sits outside the corner, along each axis. */
const CORNER_OUT = 5;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function ResizeHandles({ doc }: { doc?: Document }) {
  const getPuck = useGetPuck();
  const selected = usePuck((s) => s.selectedItem);
  const id = selected?.props.id as string | undefined;
  const type = selected?.type;
  const active = useActivePart();
  const fields = type ? getPuck().config.components[type]?.fields : undefined;
  const props = (selected?.props ?? {}) as Record<string, unknown>;
  // A clicked part with settings of its own (the Hero's parts, a form's fields and button).
  const model = active && active.id === id ? partModel(props, active.part, fields) : null;
  const part = model?.name ?? null;
  const sizeKind: SizeKind = part && BUTTON_PARTS.has(part) ? "button" : (type && SIZE_KINDS[type]) || "box";
  // The Textstil the Textstorlek badge changes: the part's own, or the
  // block's when it shows one (the Hero's is hidden, its parts have theirs).
  const textProp = textPropOf(fields, part);
  const [box, setBox] = useState<Box | null>(null);
  const [readout, setReadout] = useState<string | null>(null);

  // Follow the block on every frame: it moves with scrolling, edits and
  // layout changes, and this is cheap for one element.
  useEffect(() => {
    const win = doc?.defaultView;
    if (!doc || !win || !id || !type) return;
    let frame = 0;
    const tick = () => {
      const next = measure(doc, id, type, sizeKind, part, !!textProp);
      setBox((prev) => (sameBox(prev, next) ? prev : next));
      frame = win.requestAnimationFrame(tick);
    };
    frame = win.requestAnimationFrame(tick);
    return () => win.cancelAnimationFrame(frame);
  }, [doc, id, type, sizeKind, part, textProp]);

  if (!doc) return null;
  const visible = box && box.id === id;

  function startDrag(event: ReactPointerEvent<HTMLElement>, handle: Handle) {
    const win = doc?.defaultView;
    const item = id ? getPuck().getItemById(id) : undefined;
    if (!win || !box || !id || !item) return;
    event.preventDefault();
    event.stopPropagation();

    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const props = item.props as Record<string, unknown>;
    // From the props as they are now, so a drag starts from the latest values.
    const target: Target = { sizeKind, part: part ? partModel(props, part, fields) : null };
    const start = box;
    const startX = event.clientX;
    const startY = event.clientY;
    let patch: Record<string, unknown> | null = null;
    // The Kolumner block's widths when the element outgrows its column.
    let columnPatch: { id: string; patch: Record<string, unknown> } | null = null;
    const columns = start.column ? getPuck().getItemById(start.column.id) : undefined;
    let frame = 0;
    const apply = (record: boolean) => {
      // The column first, unrecorded: the element's change records both as one undo step.
      if (columnPatch) updateBlockProps(getPuck(), columnPatch.id, columnPatch.patch, false);
      if (patch) updateBlockProps(getPuck(), id, patch, record);
    };

    // In-between steps skip the undo history; the last one is recorded.
    const onMove = (move: PointerEvent) => {
      const result = dragResult(handle, target, move.clientX - startX, move.clientY - startY, start, props);
      patch = result.patch;
      if (start.column && columns && result.width !== undefined) {
        const widths = growColumn(start.column, columns.props as Record<string, unknown>, result.width);
        // Back to how it was when the element shrinks again during the drag.
        columnPatch = { id: start.column.id, patch: { widths: widths ?? columns.props.widths } };
      }
      setReadout(result.readout);
      frame ||= win.requestAnimationFrame(() => {
        frame = 0;
        apply(false);
      });
    };
    const onUp = () => {
      win.cancelAnimationFrame(frame);
      apply(true);
      setReadout(null);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
    };
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
  }

  const handleProps = (handle: Handle, title: string): HandleEvents => ({
    title,
    onPointerDown: (event) => startDrag(event, handle),
    onClick: (event) => event.stopPropagation(),
  });

  const spacing = withSpacingDefaults(model ? model.spacing : (props.spacing as Partial<Spacing> | undefined));
  const axes = sizeAxes({ sizeKind, part: model });
  // A part's space is its margins: around the part, not inside an anchor.
  const anchor = box ? (part ? outsetBy(box.size, spacing) : box.anchor) : null;

  // Badges stay fully inside the page, also on blocks that reach its edges.
  const pageWidth = doc.documentElement.clientWidth;
  const inside = ({ x, y }: { x: number; y: number }) => ({
    x: clamp(x, BADGE_MARGIN, pageWidth - BADGE_MARGIN),
    y: Math.max(BADGE_MARGIN, y),
  });

  // Where the badges go: the corners first, then the space badges, each
  // moved further out from its edge while it would cover one placed before.
  const badges = visible
    ? (() => {
        const placed: Point[] = [];
        const sizeAt = belowActions(doc, inside({ x: box.size.left + box.size.width + CORNER_OUT, y: box.size.top - CORNER_OUT }));
        placed.push(sizeAt);
        let textAt: Point | null = null;
        if (box.text && textProp) {
          let at = inside({ x: box.text.left + box.text.width + CORNER_OUT, y: box.text.top + box.text.height + CORNER_OUT });
          for (let i = 0; i < 3 && placed.some((p) => overlaps(p, at)); i++) at = { ...at, y: at.y + BADGE + 2 };
          textAt = at;
          placed.push(at);
        }
        const inner = insetBy(anchor!, spacing);
        const space = (["top", "bottom", "left", "right"] as const).map((side) => {
          // Just outside where the block itself starts (the space's inner edge).
          let at = inside(edgePoint(inner, side, 0, BADGE / 2 + 1));
          for (let i = 0; i < 3 && placed.some((p) => overlaps(p, at)); i++) at = inside(movePoint(at, side, BADGE + 2));
          placed.push(at);
          return { side, at };
        });
        return { sizeAt, textAt, space };
      })()
    : null;

  return createPortal(
    // Outside the blocks, so Puck's block dragging doesn't see these
    // pointer events; startDrag stops them from going further.
    <div data-editor-handles style={{ position: "absolute", left: 0, top: 0, zIndex: 2147483000 }}>
      {visible && (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute border border-dashed border-violet-500/70"
            style={{ left: box.size.left, top: box.size.top, width: box.size.width, height: box.size.height }}
          />
          <SpaceZones anchor={anchor!} spacing={spacing} dragging={!!readout} />
          <Badge
            {...badges!.sizeAt}
            edge={axes.width && axes.height ? "corner" : axes.width ? "right" : "top"}
            variant="size"
            {...handleProps({ kind: "size" }, SIZE_TITLE[`${axes.width}${axes.height}`] ?? SIZE_TITLE.truetrue)}
          />
          {badges!.textAt && textProp && (
            <Badge
              {...badges!.textAt}
              edge="textCorner"
              variant="text"
              {...handleProps({ kind: "text", prop: textProp }, "Textstorlek: dra utåt för större text, inåt för mindre")}
            />
          )}
          {badges!.space.map(({ side, at }) => (
            <Badge
              key={`space-${side}`}
              {...at}
              edge={side}
              variant="space"
              {...handleProps({ kind: "space", side }, SPACE_TITLES[side])}
            />
          ))}
          {box.dividers.map((x, index) => (
            <Divider
              key={index}
              x={x}
              y={box.size.top + box.size.height / 2}
              {...handleProps({ kind: "divider", index }, "Dra för att ändra kolumnernas bredd")}
            />
          ))}
          {readout && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 rounded-md bg-zinc-950 px-2 py-1 text-xs font-semibold whitespace-nowrap text-white shadow"
              style={{ left: box.size.left + box.size.width / 2, top: Math.max(0, anchor!.top - 30) }}
            >
              {readout}
            </span>
          )}
        </>
      )}
    </div>,
    doc.body,
  );
}

/** By `${width}${height}`: what the size badge changes. */
const SIZE_TITLE: Record<string, string> = {
  truetrue: "Storlek: dra utåt för att göra det större, inåt för mindre",
  truefalse: "Storlek: dra utåt för bredare, inåt för smalare",
  falsetrue: "Storlek: dra utåt för högre, inåt för lägre",
};

/** What the size badge changes: the Hero only its height, a text part only its width. */
function sizeAxes({ sizeKind, part }: Target) {
  if (part) return { width: true, height: part.hasHeight };
  if (sizeKind === "hero") return { width: false, height: true };
  return { width: true, height: true };
}

/**
 * The size badge's spot, moved below Puck's own buttons for the block
 * (name, duplicate, delete) when they are there, as on a block at the
 * very top of the page.
 */
function belowActions(doc: Document, point: Point): Point {
  const win = doc.defaultView;
  const actions = doc.querySelector('[class*="_DraggableComponent-actions_"]');
  if (!win || !actions) return point;
  const r = actions.getBoundingClientRect();
  const left = r.left + win.scrollX - BADGE_MARGIN;
  const right = r.right + win.scrollX + BADGE_MARGIN;
  const top = r.top + win.scrollY - BADGE_MARGIN;
  const bottom = r.bottom + win.scrollY + BADGE_MARGIN;
  const covered = point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
  return covered ? { x: point.x, y: bottom + 2 } : point;
}

const SPACE_TITLES: Record<SpacingSide, string> = {
  top: "Avstånd: dra uppåt för mer luft ovanför, nedåt för mindre",
  bottom: "Avstånd: dra nedåt för mer luft under, uppåt för mindre",
  left: "Avstånd: dra åt vänster för mer luft till vänster, åt höger för mindre",
  right: "Avstånd: dra åt höger för mer luft till höger, åt vänster för mindre",
};

/** A part with its space (margins) around it. */
function outsetBy(rect: Rect, spacing: Spacing): Rect {
  return {
    left: rect.left - spacing.left,
    top: rect.top - spacing.top,
    width: rect.width + spacing.left + spacing.right,
    height: rect.height + spacing.top + spacing.bottom,
    room: rect.room,
  };
}

/** The anchor without its space: where the block itself starts. */
function insetBy(anchor: Rect, spacing: Spacing): Rect {
  return {
    left: anchor.left + spacing.left,
    top: anchor.top + spacing.top,
    width: Math.max(0, anchor.width - spacing.left - spacing.right),
    height: Math.max(0, anchor.height - spacing.top - spacing.bottom),
    room: anchor.room,
  };
}

type Point = { x: number; y: number };

/** The middle of one edge of `rect`, moved `offset` px along the edge and `out` px away from the rect. */
function edgePoint(rect: Rect, edge: Edge, offset: number, out = 0): Point {
  switch (edge) {
    case "top":
      return { x: rect.left + rect.width / 2 + offset, y: rect.top - out };
    case "bottom":
      return { x: rect.left + rect.width / 2 + offset, y: rect.top + rect.height + out };
    case "left":
      return { x: rect.left - out, y: rect.top + rect.height / 2 + offset };
    case "right":
      return { x: rect.left + rect.width + out, y: rect.top + rect.height / 2 + offset };
  }
}

/** `point` moved `by` px out past `edge`. */
function movePoint(point: Point, edge: Edge, by: number): Point {
  const x = edge === "left" ? -by : edge === "right" ? by : 0;
  const y = edge === "top" ? -by : edge === "bottom" ? by : 0;
  return { x: point.x + x, y: point.y + y };
}

/** Whether badges centered at `a` and `b` would cover each other (with a small gap). */
const overlaps = (a: Point, b: Point) => Math.abs(a.x - b.x) < BADGE + 2 && Math.abs(a.y - b.y) < BADGE + 2;

/** The Textstil prop the Textstorlek badge changes, or null when there is none to change. */
function textPropOf(fields: object | undefined, part: string | null) {
  if (!fields) return null;
  const prop = part ? `${part}Typography` : "typography";
  if (!Object.hasOwn(fields, prop)) return null;
  const field = (fields as Record<string, { visible?: boolean }>)[prop];
  return field?.visible === false ? null : prop;
}

/** The space around the block, striped, with its size on it. */
function SpaceZones({ anchor, spacing, dragging }: { anchor: Rect; spacing: Spacing; dragging: boolean }) {
  const stripes = "repeating-linear-gradient(45deg, rgb(139 92 246 / 0.28) 0 6px, rgb(139 92 246 / 0.1) 6px 12px)";
  const inner = insetBy(anchor, spacing);
  const zones = [
    { key: "top", left: anchor.left, top: anchor.top, width: anchor.width, height: spacing.top, value: spacing.top },
    { key: "bottom", left: anchor.left, top: inner.top + inner.height, width: anchor.width, height: spacing.bottom, value: spacing.bottom },
    { key: "left", left: anchor.left, top: inner.top, width: spacing.left, height: inner.height, value: spacing.left },
    { key: "right", left: inner.left + inner.width, top: inner.top, width: spacing.right, height: inner.height, value: spacing.right },
  ];
  return zones.map(
    (zone) =>
      zone.value > 0 && (
        <div
          key={zone.key}
          aria-hidden
          className="pointer-events-none absolute flex items-center justify-center"
          style={{ left: zone.left, top: zone.top, width: zone.width, height: zone.height, background: stripes }}
        >
          {Math.min(zone.width, zone.height) >= 18 && !dragging && (
            <span className="rounded bg-violet-600 px-1.5 text-[11px] leading-4 font-semibold text-white">{zone.value} px</span>
          )}
        </div>
      ),
  );
}

type HandleEvents = {
  title: string;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onClick: (event: React.MouseEvent) => void;
};

type BadgeEdge = Edge | "corner" | "textCorner";

const CURSORS: Record<BadgeEdge, string> = {
  top: "cursor-ns-resize",
  bottom: "cursor-ns-resize",
  left: "cursor-ew-resize",
  right: "cursor-ew-resize",
  corner: "cursor-nesw-resize",
  textCorner: "cursor-nwse-resize",
};

const BADGE_ICONS: Record<"size" | "space" | "text", ReactNode> = { size: SIZE_ICON, space: SPACE_ICON, text: TEXT_SIZE_ICON };

/** A round badge on an edge: filled for size and text size, outlined for space. */
function Badge({
  x,
  y,
  edge,
  variant,
  ...rest
}: { x: number; y: number; edge: BadgeEdge; variant: "size" | "space" | "text" } & HandleEvents) {
  const icon = BADGE_ICONS[variant];
  return (
    <span
      aria-label={rest.title}
      {...rest}
      style={{ left: x, top: y, width: BADGE, height: BADGE, touchAction: "none" }}
      className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[1.5px] border-violet-600 shadow-md transition-transform hover:scale-125 ${
        CURSORS[edge]
      } ${variant === "space" ? "bg-(--editor-surface) text-violet-700" : "bg-violet-600 text-white ring-[1.5px] ring-white"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`size-2.5 ${edge === "left" || edge === "right" ? (variant === "space" ? "rotate-90" : "") : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {icon}
      </svg>
    </span>
  );
}

function Divider({ x, y, ...rest }: { x: number; y: number } & HandleEvents) {
  return (
    <span
      aria-label={rest.title}
      {...rest}
      style={{ left: x, top: y, touchAction: "none" }}
      className="absolute h-12 w-2.5 -translate-x-1/2 -translate-y-1/2 cursor-col-resize rounded-full border-2 border-violet-600 bg-(--editor-surface) shadow-md transition-transform hover:scale-125"
    />
  );
}

/** The first element matching `selector` that belongs to this block, not to a block inside it. */
function own(wrapper: Element, selector: string) {
  if (wrapper.matches(selector)) return wrapper as HTMLElement;
  for (const element of wrapper.querySelectorAll<HTMLElement>(selector)) {
    if (element.closest("[data-puck-component]") === wrapper) return element;
  }
  return null;
}

function toRect(element: Element, win: Window, room?: number): Rect {
  const rect = element.getBoundingClientRect();
  return {
    left: rect.left + win.scrollX,
    top: rect.top + win.scrollY,
    width: rect.width,
    height: rect.height,
    room: room ?? rect.width,
  };
}

function measure(
  doc: Document,
  id: string,
  type: string,
  sizeKind: SizeKind,
  part: string | null,
  hasText: boolean,
): Box | null {
  const win = doc.defaultView;
  const wrapper = doc.querySelector(`[data-puck-component="${CSS.escape(id)}"]`);
  if (!win || !wrapper) return null;
  const anchorElement = own(wrapper, "[data-anchor]");
  if (!anchorElement) return null;
  const anchor = toRect(anchorElement, win);
  const content = own(wrapper, "[data-resize-box]");

  // What the size badges resize.
  let sizeElement: Element | null;
  let room = anchor.width;
  let centered = false;
  let controlHeight: number | null = null;
  if (part) {
    sizeElement = own(wrapper, `[data-part="${CSS.escape(part)}"]`);
    const parent = sizeElement?.parentElement ?? null;
    room = contentWidth(parent) ?? anchor.width;
    // A form's fields and button may grow past the form's box: the form
    // widens with them (form-block.tsx), up to the room the form has.
    if (type === "Form" && content && sizeElement && content.parentElement) {
      room = Math.max(room, contentWidth(content.parentElement) ?? room);
      // It grows on both sides when it fills a centered form (the form grows centered).
      const self = sizeElement.getBoundingClientRect();
      const form = content.getBoundingClientRect();
      const around = content.parentElement.getBoundingClientRect();
      centered =
        self.width >= form.width - 2 &&
        form.width < room - 2 &&
        Math.abs(form.left + form.right - around.left - around.right) < 2;
    } else if (sizeElement && parent) {
      // Centered in its room: then a side drag moves both of its sides.
      const self = sizeElement.getBoundingClientRect();
      const around = parent.getBoundingClientRect();
      centered = self.width < room - 2 && Math.abs(self.left + self.right - around.left - around.right) < 2;
    }
    const control = sizeElement?.querySelector("[data-part-control]");
    if (control) controlHeight = Math.round(control.getBoundingClientRect().height);
  } else if (sizeKind === "image" || sizeKind === "spacer" || sizeKind === "button") {
    sizeElement = content;
    room = contentWidth(content?.parentElement ?? null) ?? anchor.width;
  } else if (sizeKind === "hero") {
    sizeElement = own(wrapper, "[data-resize-height]");
  } else {
    // The background box if there is one, else the block's own element.
    sizeElement = own(wrapper, "[data-box]") ?? anchorElement.firstElementChild;
    room = contentWidth(anchorElement) ?? anchor.width;
  }
  const size = sizeElement ? toRect(sizeElement, win, room) : anchor;

  // The text the Textstorlek badge scales: the part, or the block's text
  // (a Knapp's button). A text's own extent, not its (often full-width)
  // element, so the badge sits at its corner; a button is all of it.
  let text: Rect | null = null;
  let textCentered = false;
  const textElement = hasText ? (part ? own(wrapper, `[data-part="${CSS.escape(part)}"]`) : content) : null;
  if (textElement) {
    const button = sizeKind === "button";
    text = button ? toRect(textElement, win) : textRect(textElement, win, 0);
    // Centered text grows on both sides.
    const around = button ? textElement.parentElement : textElement;
    if (around) {
      const whole = toRect(around, win);
      textCentered = text.width < whole.width - 2 && Math.abs(text.left * 2 + text.width - whole.left * 2 - whole.width) < 2;
    }
  }

  // In a column of Kolumner (side by side): the element may grow past it.
  const column = columnOf(doc, wrapper, win);
  if (column) {
    column.ownRoom = size.room;
    const most = column.available * (1 - (MIN_COLUMN_PERCENT / 100) * (column.count - 1));
    size.room += Math.max(0, most - column.width);
  }

  const heightElement = sizeKind === "hero" ? own(wrapper, "[data-resize-height]") : null;
  const dividers: number[] = [];
  if (type === "Columns" && content) {
    const columns = Array.from(content.children).map((child) => child.getBoundingClientRect());
    // Side by side only; on narrow screens the columns are stacked.
    if (columns.every((column, i) => i === 0 || column.left >= columns[i - 1].right - 1)) {
      for (let i = 0; i < columns.length - 1; i++) {
        dividers.push((columns[i].right + columns[i + 1].left) / 2 + win.scrollX);
      }
    }
  }
  return {
    id,
    anchor,
    size,
    heightProp: heightElement
      ? { prop: heightElement.dataset.resizeHeight ?? "", unitProp: heightElement.dataset.resizeUnit ?? "" }
      : null,
    dividers,
    screenHeight: win.innerHeight,
    centered,
    controlHeight,
    column,
    text,
    textCentered,
  };
}

/** The Kolumner column a block is directly in, if the columns are side by side. */
function columnOf(doc: Document, wrapper: Element, win: Window): ColumnInfo | null {
  const outer = wrapper.parentElement?.closest("[data-puck-component]");
  const id = outer?.getAttribute("data-puck-component");
  if (!outer || !id?.startsWith("Columns-")) return null;
  const grid = own(outer, "[data-resize-box]");
  if (!grid) return null;
  const cells = Array.from(grid.children);
  const index = cells.findIndex((cell) => cell.contains(wrapper));
  if (index < 0) return null;
  const rects = cells.map((cell) => cell.getBoundingClientRect());
  // Stacked on phones: then a column is as wide as it gets.
  if (!rects.every((r, i) => i === 0 || r.left >= rects[i - 1].right - 1)) return null;
  const gap = parseFloat(win.getComputedStyle(grid).columnGap) || 0;
  const available = (contentWidth(grid) ?? 0) - gap * (cells.length - 1);
  if (available <= 0) return null;
  return { id, index, count: cells.length, width: rects[index].width, available, ownRoom: 0 };
}

/**
 * The Kolumner widths (%) that give the column room for an element
 * `width` px wide, or null when it fits already. The other columns give
 * up the room, in proportion, never below MIN_COLUMN_PERCENT.
 */
function growColumn(column: ColumnInfo, props: Record<string, unknown>, width: number): number[] | null {
  const needed = column.width + (width - column.ownRoom);
  if (needed <= column.width + 0.5) return null;
  const fractions = columnFractions(props.count as number, props.ratio as ColumnsRatio | undefined, props.widths as number[] | undefined);
  const total = fractions.reduce((sum, f) => sum + f, 0);
  const percents = fractions.map((f) => (f / total) * 100);
  const most = 100 - MIN_COLUMN_PERCENT * (percents.length - 1);
  const mine = clamp((needed / column.available) * 100, percents[column.index], most);
  const othersTotal = 100 - percents[column.index];
  const next = percents.map((p, i) =>
    i === column.index ? mine : Math.max(MIN_COLUMN_PERCENT, othersTotal > 0 ? (p * (100 - mine)) / othersTotal : MIN_COLUMN_PERCENT),
  );
  // Whatever rounding left over goes to the growing column.
  next[column.index] = 100 - next.reduce((sum, p, i) => (i === column.index ? sum : sum + p), 0);
  return next.map((p) => Math.round(p * 10) / 10);
}

/** The rectangle the text inside `element` covers. */
function textRect(element: Element, win: Window, room: number): Rect {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  const rect = range.getBoundingClientRect();
  if (!rect.width || !rect.height) return toRect(element, win, room);
  return { left: rect.left + win.scrollX, top: rect.top + win.scrollY, width: rect.width, height: rect.height, room };
}

/** Width available inside an element (without its padding). */
function contentWidth(element: HTMLElement | null) {
  if (!element) return null;
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  if (!style) return null;
  return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

function sameRect(a: Rect, b: Rect) {
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5 &&
    Math.abs(a.room - b.room) < 0.5
  );
}

function sameBox(a: Box | null, b: Box | null) {
  if (!a || !b) return a === b;
  return (
    a.id === b.id &&
    sameRect(a.anchor, b.anchor) &&
    sameRect(a.size, b.size) &&
    a.heightProp?.prop === b.heightProp?.prop &&
    a.dividers.join() === b.dividers.join() &&
    a.centered === b.centered &&
    a.controlHeight === b.controlHeight &&
    (a.text && b.text ? sameRect(a.text, b.text) : a.text === b.text) &&
    a.textCentered === b.textCentered
  );
}

/**
 * How far a drag by (dx, dy) moves an edge outward (growing the block or
 * its space): right/bottom edges grow with the pointer, left/top against it.
 */
const outward = (edge: Edge, dx: number, dy: number) =>
  edge === "right" ? dx : edge === "left" ? -dx : edge === "bottom" ? dy : -dy;

/** The props a drag by (dx, dy) leads to, and a label to show meanwhile. */
function dragResult(
  handle: Handle,
  { sizeKind, part }: Target,
  dx: number,
  dy: number,
  start: Box,
  props: Record<string, unknown>,
): DragResult {
  if (handle.kind === "space") {
    // Away from the block is more space, toward it less, on every side
    // (like the size badges): up above, down below, out to the sides.
    // Only along the badge's own direction.
    const spacing = withSpacingDefaults(part ? part.spacing : (props.spacing as Partial<Spacing> | undefined));
    const change = outward(handle.side, dx, dy);
    const amount = clampSpacing(spacing[handle.side] + change);
    const next = { ...spacing, [handle.side]: amount };
    const names = { top: "Ovanför", bottom: "Under", left: "Vänster", right: "Höger" };
    return { patch: part ? part.patch(props, { spacing: next }) : { spacing: next }, readout: `${names[handle.side]}: ${amount} px` };
  }

  if (handle.kind === "divider") {
    const fractions = columnFractions(
      props.count as number,
      props.ratio as ColumnsRatio | undefined,
      props.widths as number[] | undefined,
    );
    const total = fractions.reduce((sum, f) => sum + f, 0);
    const percents = fractions.map((f) => (f / total) * 100);
    const i = handle.index;
    const pair = percents[i] + percents[i + 1];
    const left = clamp(percents[i] + (dx / start.size.width) * 100, MIN_COLUMN_PERCENT, pair - MIN_COLUMN_PERCENT);
    percents[i] = left;
    percents[i + 1] = pair - left;
    const widths = percents.map((p) => Math.round(p * 10) / 10);
    return { patch: { widths }, readout: widths.map((w) => `${Math.round(w)} %`).join(" / ") };
  }

  const target = { sizeKind, part };
  if (handle.kind === "text") return textScale(handle.prop, target, dx, dy, start, props);

  // The corner badge scales the whole element, keeping its shape: out
  // (right or up) for bigger, in for smaller, whichever way was dragged
  // more. Turned into the same width and height changes as dragging its
  // right and top edges by that much (see sizeAxes for what changes).
  const axes = sizeAxes(target);
  const factor = widthFactor(target, start, props);
  const width = Math.max(1, start.size.width);
  const height = Math.max(1, start.controlHeight ?? start.size.height);
  let widthX = width + factor * dx;
  // A centered element that outgrows its column fills it, and the column
  // grows to the right: from there on its right edge moves with the pointer.
  if (start.column && factor === 2) {
    const toFill = Math.max(0, (start.column.ownRoom - width) / 2);
    if (dx > toFill) widthX = Math.max(width, start.column.ownRoom) + (dx - toFill);
  }
  const scaleX = widthX / width;
  const scaleY = (height - dy) / height;
  const scale = Math.max(0.05, Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY);
  // The pointer moves that give exactly that scale on each side.
  const scaledDx = (width * (scale - 1)) / factor;
  const scaledDy = -height * (scale - 1);

  const newWidth = Math.min(start.size.room, width * scale);
  // An image's width scales it, keeping its shape already.
  if (sizeKind === "image") return { ...edgeSize("right", target, scaledDx, 0, start, props), width: newWidth };
  let patch: Record<string, unknown> = {};
  const readouts: string[] = [];
  if (axes.width) {
    const result = edgeSize("right", target, scaledDx, 0, start, props);
    patch = result.patch;
    readouts.push(result.readout);
  }
  if (axes.height) {
    // From the props with the new width in them.
    const result = edgeSize("top", target, 0, scaledDy, start, { ...props, ...patch });
    patch = { ...patch, ...result.patch };
    readouts.push(result.readout);
  }
  return { patch, readout: readouts.join(" · "), width: axes.width ? newWidth : undefined };
}

/**
 * The Textstorlek badge: scales the text (its Textstil size `prop`), out
 * (right or down) for bigger, in for smaller, whichever way was dragged
 * more. A width set on a text part scales with it.
 */
function textScale(
  prop: string,
  { part }: Target,
  dx: number,
  dy: number,
  start: Box,
  props: Record<string, unknown>,
): DragResult {
  const text = start.text ?? start.size;
  // The corner follows the pointer: right edge (both edges when centered) and bottom edge.
  const factor = start.textCentered ? 2 : 1;
  const scaleX = (text.width + factor * dx) / Math.max(1, text.width);
  const scaleY = (text.height + dy) / Math.max(1, text.height);
  const scale = Math.max(0.1, Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY);
  const typography = withTypographyDefaults(props[prop] as Partial<Typography> | undefined);
  const { min, max } = TYPOGRAPHY_RANGES.size;
  const size = Math.round(clamp(typography.size * scale, min, max));
  const patch: Record<string, unknown> = { [prop]: { ...typography, size } };
  // A button's width stays: the button is sized by its own badge.
  const width = part && !part.hasHeight ? props[`${part.name}Width`] : 0;
  if (part && typeof width === "number" && width > 0) {
    Object.assign(patch, part.patch(props, { width: Math.round(clamp(width * (size / typography.size), 40, start.size.room)) }));
  }
  // No width: a bigger text wraps onto more lines, it never needs a wider column.
  return { patch, readout: `Textstorlek ${size} %` };
}

/** How much wider an element gets per px its right edge moves: 2 when it is centered (it grows on both sides). */
function widthFactor({ sizeKind, part }: Target, start: Box, props: Record<string, unknown>) {
  if (part) return start.centered ? 2 : 1;
  if (sizeKind === "image") return 2;
  if (sizeKind === "button") return props.align === "center" ? 2 : 1;
  if (sizeKind === "hero") return 1;
  return withBoxDefaults(props.bgBox as object | undefined).position === "center" ? 2 : 1;
}

/** A size change from moving one edge of the block (or part) by (dx, dy). */
function edgeSize(
  edge: Edge,
  { sizeKind, part }: Target,
  dx: number,
  dy: number,
  start: Box,
  props: Record<string, unknown>,
): { patch: Record<string, unknown>; readout: string } {
  const grow = outward(edge, dx, dy);
  const horizontal = edge === "left" || edge === "right";
  const size = start.size;

  if (sizeKind === "image") {
    // Images are centered, so a side edge moves both sides: twice the
    // distance. Top and bottom scale the image, keeping its shape.
    const width = horizontal
      ? clamp(size.width + 2 * grow, 40, size.room)
      : clamp(size.width * ((size.height + grow) / Math.max(1, size.height)), 40, size.room);
    const fills = width >= size.room - 2;
    if (props.widthUnit === "%") {
      const share = fills ? 100 : Math.max(1, Math.round((width / size.room) * 100));
      return { patch: { widthPx: share }, readout: `${share} %` };
    }
    return { patch: { widthPx: fills ? 0 : Math.round(width) }, readout: fills ? "Fyller bredden" : `${Math.round(width)} px` };
  }

  // A part (a text's width, a button's or field's size). Centered ones
  // grow on both sides, so twice the pointer distance.
  if (part) {
    const factor = start.centered ? 2 : 1;
    if (horizontal) {
      const width = Math.round(clamp(size.width + factor * grow, 40, size.room));
      return { patch: part.patch(props, { width }), readout: `Bredd ${width} px` };
    }
    // A field's height is its input box's, not the label's too.
    const height = Math.round(clamp((start.controlHeight ?? size.height) + grow, part.minHeight, part.maxHeight));
    return { patch: part.patch(props, { height }), readout: `Höjd ${height} px` };
  }

  // A Knapp block's button.
  if (sizeKind === "button") {
    const factor = props.align === "center" ? 2 : 1;
    if (horizontal) {
      const width = Math.round(clamp(size.width + factor * grow, 40, size.room));
      return { patch: { buttonWidth: width }, readout: `Bredd ${width} px` };
    }
    const height = Math.round(clamp(size.height + grow, 24, 200));
    return { patch: { buttonHeight: height }, readout: `Höjd ${height} px` };
  }

  if (sizeKind === "spacer" && !horizontal) {
    const height = Math.round(clamp(size.height + grow, 4, 800));
    return { patch: { height }, readout: `${height} px` };
  }

  if (sizeKind === "hero" && start.heightProp) {
    const { prop, unitProp } = start.heightProp;
    const pixels = clamp(size.height + grow, 120, 2000);
    // Keep the unit that's chosen: pixels or % of the screen height.
    if (props[unitProp] === "vh") {
      const share = Math.round(clamp((pixels / start.screenHeight) * 100, 10, 200));
      return { patch: { [prop]: share }, readout: `${share} % av skärmhöjden` };
    }
    return { patch: { [prop]: Math.round(pixels) }, readout: `${Math.round(pixels)} px` };
  }

  // The block's box (bgBox): width from the sides, minimum height from top/bottom.
  const box = withBoxDefaults(props.bgBox as object | undefined);
  if (horizontal) {
    // A centered box grows on both sides, so twice the pointer distance.
    const factor = box.position === "center" ? 2 : 1;
    const width = clamp(size.width + factor * grow, 60, size.room);
    if (width >= size.room - 2) return { patch: { bgBox: { ...box, width: 0 } }, readout: "Hela bredden" };
    // Keep the unit that's chosen: pixels or % of the screen (page) width.
    if (box.widthUnit === "%") {
      const share = Math.round((width / size.room) * 100);
      return { patch: { bgBox: { ...box, width: share } }, readout: `${share} % av bredden` };
    }
    return { patch: { bgBox: { ...box, width: Math.round(width) } }, readout: `Bredd ${Math.round(width)} px` };
  }
  const height = clamp(size.height + grow, 0, 1200);
  if (box.heightUnit === "vh") {
    const share = Math.round(clamp((height / start.screenHeight) * 100, 0, 200));
    return { patch: { bgBox: { ...box, height: share } }, readout: `Höjd ${share} % av skärmhöjden` };
  }
  return { patch: { bgBox: { ...box, height: Math.round(height) } }, readout: `Höjd ${Math.round(height)} px` };
}
