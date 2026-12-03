"use client";

import { createUsePuck, useGetPuck } from "@puckeditor/core";
import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { columnFractions, type ColumnsRatio } from "@/components/page-blocks/blocks";
import { SIZE_ICON, SPACE_ICON } from "@/components/page-blocks/editor-icons";
import { updateBlockProps } from "@/components/page-blocks/update-block";
import { withBoxDefaults } from "@/lib/page/box";
import type { PageConfig } from "@/lib/page/config";
import { clampSpacing, type Spacing, type SpacingSide, withSpacingDefaults } from "@/lib/page/spacing";
import { useActivePart } from "./active-part";

const usePuck = createUsePuck<PageConfig>();

// Canva-style handles on the selected block, inside the preview iframe.
// Every block gets the same two sets, one on each of its four sides:
//
//   Avstånd (outlined badges, SPACE_ICON) - the space around the block
//     (lib/page/spacing.ts). Drag away from the block for more space.
//   Storlek (filled badges, SIZE_ICON) - the size of the block itself.
//     What that is depends on the block:
//       image  - Bild: its width; top/bottom scale it, keeping its shape
//       spacer - Mellanrum: its height (top/bottom), its box's width
//       hero   - Hero: its height (top/bottom); it is always full width
//       button - Knapp: the button itself, its width and height
//       box    - every other block: the box it is drawn in (bgBox), its
//                width (left/right) and minimum height (top/bottom)
//
// A clicked part of a block (the Hero's title, subtitle or button, see
// active-part.ts) gets the handles instead: its own width (and the
// button's height), and its own space (props `<part>Width`, `<part>Spacing`).
// Kolumner also gets a grip on each divider for the columns' widths.
// Blocks mark elements for this: `data-anchor` (holds the space, see
// lib/page/config.tsx), `data-resize-box` (the content), `data-box` (the
// background box) and `data-resize-height` (the Hero's height).

type SizeKind = "image" | "spacer" | "hero" | "button" | "box";

const SIZE_KINDS: Partial<Record<string, SizeKind>> = { Image: "image", Spacer: "spacer", Hero: "hero", Button: "button" };

/** What a drag changes: the whole block, or one part of it (e.g. the Hero's "cta"). */
type Target = { sizeKind: SizeKind; part: string | null };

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
};

type Handle =
  | { kind: "space"; side: SpacingSide }
  | { kind: "size"; edge: Edge }
  | { kind: "divider"; index: number };

const MIN_COLUMN_PERCENT = 10;
/** How far a badge's center stays from the page's edges (half a badge, and a little). */
const BADGE_MARGIN = 14;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function ResizeHandles({ doc }: { doc?: Document }) {
  const getPuck = useGetPuck();
  const selected = usePuck((s) => s.selectedItem);
  const id = selected?.props.id as string | undefined;
  const type = selected?.type;
  const active = useActivePart();
  const fields = type ? getPuck().config.components[type]?.fields : undefined;
  // A clicked part with settings of its own for space (the Hero's parts).
  const part = active && active.id === id && fields?.[`${active.part}Spacing`] ? active.part : null;
  const sizeKind: SizeKind = part === "cta" ? "button" : (type && SIZE_KINDS[type]) || "box";
  const target: Target = { sizeKind, part };
  const [box, setBox] = useState<Box | null>(null);
  const [readout, setReadout] = useState<string | null>(null);

  // Follow the block on every frame: it moves with scrolling, edits and
  // layout changes, and this is cheap for one element.
  useEffect(() => {
    const win = doc?.defaultView;
    if (!doc || !win || !id || !type) return;
    let frame = 0;
    const tick = () => {
      const next = measure(doc, id, type, sizeKind, part);
      setBox((prev) => (sameBox(prev, next) ? prev : next));
      frame = win.requestAnimationFrame(tick);
    };
    frame = win.requestAnimationFrame(tick);
    return () => win.cancelAnimationFrame(frame);
  }, [doc, id, type, sizeKind, part]);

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
    const start = box;
    const startX = event.clientX;
    const startY = event.clientY;
    let patch: Record<string, unknown> | null = null;
    let frame = 0;

    // In-between steps skip the undo history; the last one is recorded.
    const onMove = (move: PointerEvent) => {
      const result = dragResult(handle, target, move.clientX - startX, move.clientY - startY, start, props);
      patch = result.patch;
      setReadout(result.readout);
      frame ||= win.requestAnimationFrame(() => {
        frame = 0;
        if (patch) updateBlockProps(getPuck(), id, patch, false);
      });
    };
    const onUp = () => {
      win.cancelAnimationFrame(frame);
      if (patch) updateBlockProps(getPuck(), id, patch, true);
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

  const props = (selected?.props ?? {}) as Record<string, unknown>;
  const spacing = withSpacingDefaults(props[part ? `${part}Spacing` : "spacing"] as Partial<Spacing> | undefined);
  // The Hero is always full width; a text part only has a width.
  const sizeEdges: Edge[] = part
    ? part === "cta"
      ? ["top", "bottom", "left", "right"]
      : ["left", "right"]
    : sizeKind === "hero"
      ? ["top", "bottom"]
      : ["top", "bottom", "left", "right"];
  // A part's space is its margins: around the part, not inside an anchor.
  const anchor = box ? (part ? outsetBy(box.size, spacing) : box.anchor) : null;

  // Badges stay fully inside the page, also on blocks that reach its edges.
  const pageWidth = doc.documentElement.clientWidth;
  const inside = ({ x, y }: { x: number; y: number }) => ({
    x: clamp(x, BADGE_MARGIN, pageWidth - BADGE_MARGIN),
    y: Math.max(BADGE_MARGIN, y),
  });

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
          {sizeEdges.map((edge) => (
            <Badge
              key={`size-${edge}`}
              {...inside(edgePoint(box.size, edge, 0))}
              edge={edge}
              variant="size"
              {...handleProps({ kind: "size", edge }, SIZE_TITLES[edge])}
            />
          ))}
          {(["top", "bottom", "left", "right"] as const).map((side) => (
            <Badge
              key={`space-${side}`}
              // Beside the size badge on the same side, at the space's inner edge.
              {...inside(edgePoint(insetBy(anchor!, spacing), side, 30))}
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

const SIZE_TITLES: Record<Edge, string> = {
  top: "Storlek: dra för att ändra höjden",
  bottom: "Storlek: dra för att ändra höjden",
  left: "Storlek: dra för att ändra bredden",
  right: "Storlek: dra för att ändra bredden",
};

const SPACE_TITLES: Record<SpacingSide, string> = {
  top: "Avstånd: dra nedåt för mer luft ovanför",
  bottom: "Avstånd: dra nedåt för mer luft under",
  left: "Avstånd: dra åt höger för mer luft till vänster",
  right: "Avstånd: dra åt vänster för mer luft till höger",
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

/** The middle of one edge of `rect`, moved `offset` px along the edge. */
function edgePoint(rect: Rect, edge: Edge, offset: number) {
  switch (edge) {
    case "top":
      return { x: rect.left + rect.width / 2 + offset, y: rect.top };
    case "bottom":
      return { x: rect.left + rect.width / 2 + offset, y: rect.top + rect.height };
    case "left":
      return { x: rect.left, y: rect.top + rect.height / 2 + offset };
    case "right":
      return { x: rect.left + rect.width, y: rect.top + rect.height / 2 + offset };
  }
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

const CURSORS: Record<Edge, string> = {
  top: "cursor-ns-resize",
  bottom: "cursor-ns-resize",
  left: "cursor-ew-resize",
  right: "cursor-ew-resize",
};

/** A round badge on an edge: filled for size, outlined for space. */
function Badge({
  x,
  y,
  edge,
  variant,
  ...rest
}: { x: number; y: number; edge: Edge; variant: "size" | "space" } & HandleEvents) {
  const icon: ReactNode = variant === "size" ? SIZE_ICON : SPACE_ICON;
  return (
    <span
      aria-label={rest.title}
      {...rest}
      style={{ left: x, top: y, touchAction: "none" }}
      className={`absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-violet-600 shadow-md transition-transform hover:scale-125 ${
        CURSORS[edge]
      } ${variant === "size" ? "bg-violet-600 text-white ring-2 ring-white" : "bg-(--editor-surface) text-violet-700"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`size-3.5 ${edge === "left" || edge === "right" ? (variant === "space" ? "rotate-90" : "") : ""}`}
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

function measure(doc: Document, id: string, type: string, sizeKind: SizeKind, part: string | null): Box | null {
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
  if (part) {
    sizeElement = own(wrapper, `[data-part="${CSS.escape(part)}"]`);
    room = contentWidth(sizeElement?.parentElement ?? null) ?? anchor.width;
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
  };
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
    a.dividers.join() === b.dividers.join()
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
): { patch: Record<string, unknown>; readout: string } {
  if (handle.kind === "space") {
    // Down is more space above and below (the block's top edge follows the
    // pointer; below, the next block is pulled down). On the sides, pushing
    // in toward the middle is more space.
    const prop = part ? `${part}Spacing` : "spacing";
    const spacing = withSpacingDefaults(props[prop] as Partial<Spacing> | undefined);
    const change = { top: dy, bottom: dy, left: dx, right: -dx }[handle.side];
    const amount = clampSpacing(spacing[handle.side] + change);
    const names = { top: "Ovanför", bottom: "Under", left: "Vänster", right: "Höger" };
    return { patch: { [prop]: { ...spacing, [handle.side]: amount } }, readout: `${names[handle.side]}: ${amount} px` };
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

  const { edge } = handle;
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

  // A button (Knapp, or the Hero's), or a text part's width. Centered ones
  // grow on both sides, so twice the pointer distance.
  if (sizeKind === "button" || part) {
    const align = (part && props[`${part}Align`]) || props.align;
    const factor = align === "center" ? 2 : 1;
    const [widthProp, heightProp] = part ? [`${part}Width`, `${part}Height`] : ["buttonWidth", "buttonHeight"];
    if (horizontal) {
      const width = Math.round(clamp(size.width + factor * grow, 40, size.room));
      return { patch: { [widthProp]: width }, readout: `Bredd ${width} px` };
    }
    const height = Math.round(clamp(size.height + grow, 24, 200));
    return { patch: { [heightProp]: height }, readout: `Höjd ${height} px` };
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
