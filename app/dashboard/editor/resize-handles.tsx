"use client";

import { createUsePuck, useGetPuck } from "@puckeditor/core";
import { type PointerEvent as ReactPointerEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { columnFractions, type ColumnsRatio } from "@/components/page-blocks/blocks";
import { resolveBasePx, type TypographyMetadata } from "@/components/page-blocks/typography-field";
import { updateBlockProps } from "@/components/page-blocks/update-block";
import { withBoxDefaults } from "@/lib/page/box";
import { clampSpacing, type Spacing, withSpacingDefaults } from "@/lib/page/spacing";
import type { PageConfig } from "@/lib/page/config";
import { TYPOGRAPHY_RANGES, withTypographyDefaults } from "@/lib/page/typography";
import { useActivePart } from "./active-part";

const usePuck = createUsePuck<PageConfig>();

// Canva-style resize handles on the selected block, inside the preview
// iframe. What a drag changes depends on the block:
//   width   - Bild: the image width in pixels (left/right edges)
//   height  - Mellanrum: the height in pixels (bottom edge)
//   text    - Hero, Rubrik, Text, Knapp: the text size (corner); on the
//             Hero, of the clicked part (title, subtitle, button)
//   columns - Kolumner: the widths of two neighboring columns (dividers)
//   box     - Grupp: only its background box (below)
// Blocks mark the element to put handles on with `data-resize-box`.
// Blocks with a background box (BlockBackground, `data-box`) also get
// filled handles for the box's width and height, and an element marked
// `data-resize-height="<prop>"` (Hero) gets one for its height in pixels.
// Every block also gets two ↕ pills for its space above and below
// (Avstånd, lib/page/spacing.ts): drag them down for more space, up for
// less. The space itself is shown striped while the block is selected.

type Mode = "width" | "height" | "text" | "columns" | "box";

const MODES: Partial<Record<string, Mode>> = {
  Image: "width",
  Spacer: "height",
  Hero: "text",
  Heading: "text",
  Text: "text",
  Button: "text",
  Columns: "columns",
  Section: "box",
};

/** A rectangle in document coordinates, and the width available to it. */
type Rect = { left: number; top: number; width: number; height: number; room: number };

/** The content's handle box, its background box (if any) and column dividers (x positions). */
type Box = Rect & {
  id: string;
  frame: Rect | null;
  section: (Rect & { prop: string; unitProp: string }) | null;
  /** The block's anchor, which holds its space above and below. */
  anchor: Rect | null;
  dividers: number[];
  /** The preview's screen height, for sizes in % of it. */
  screenHeight: number;
};

type Handle =
  | { kind: "left" | "right" | "bottom" | "boxHeight" }
  /** `prop` is the typography prop the drag changes, e.g. the Hero's titleTypography. */
  | { kind: "corner"; prop: string }
  | { kind: "boxWidth"; side: "left" | "right" }
  | { kind: "sectionHeight"; prop: string; unitProp: string }
  | { kind: "divider"; index: number }
  | { kind: "spaceTop" | "spaceBottom" };

const MIN_COLUMN_PERCENT = 10;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function ResizeHandles({ doc }: { doc?: Document }) {
  const getPuck = useGetPuck();
  const selected = usePuck((s) => s.selectedItem);
  const id = selected?.props.id;
  const mode = selected ? MODES[selected.type] : undefined;
  // Blocks with text parts (the Hero) size each part on its own: the
  // clicked part, else the first one (the title). `part` is that part.
  const active = useActivePart();
  const fields = selected ? getPuck().config.components[selected.type]?.fields : undefined;
  const clicked = active && active.id === id ? active.part : null;
  const part = clicked && fields?.[`${clicked}Typography`] ? clicked : fields?.titleTypography ? "title" : null;
  const textProp = part ? `${part}Typography` : "typography";
  const [box, setBox] = useState<Box | null>(null);
  const [readout, setReadout] = useState<string | null>(null);

  // Follow the block on every frame: it moves with scrolling, edits and
  // layout changes, and this is cheap for one element.
  useEffect(() => {
    const win = doc?.defaultView;
    if (!doc || !win || !id || !mode) return;
    let frame = 0;
    const tick = () => {
      const next = measure(doc, id, mode, part);
      setBox((prev) => (sameBox(prev, next) ? prev : next));
      frame = win.requestAnimationFrame(tick);
    };
    frame = win.requestAnimationFrame(tick);
    return () => win.cancelAnimationFrame(frame);
  }, [doc, id, mode, part]);

  if (!doc) return null;
  const visible = box && mode && box.id === id;

  function startDrag(event: ReactPointerEvent<HTMLElement>, handle: Handle) {
    const win = doc?.defaultView;
    const item = id ? getPuck().getItemById(id) : undefined;
    if (!win || !box || !id || !item) return;
    event.preventDefault();
    event.stopPropagation();

    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const props = item.props as Record<string, unknown>;
    const field = getPuck().config.components[item.type]?.fields?.[textProp];
    const basePx = resolveBasePx(field?.metadata as TypographyMetadata | undefined, props);
    const start = box;
    const startX = event.clientX;
    const startY = event.clientY;
    let patch: Record<string, unknown> | null = null;
    let frame = 0;

    // In-between steps skip the undo history; the last one is recorded.
    const onMove = (move: PointerEvent) => {
      const result = dragResult(handle, move.clientX - startX, move.clientY - startY, start, props, basePx);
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

  const handleProps = (handle: Handle, title: string) => ({
    title,
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => startDrag(event, handle),
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
  });

  return createPortal(
    // Outside the blocks, so Puck's block dragging doesn't see these
    // pointer events; startDrag stops them from going further.
    <div style={{ position: "absolute", left: 0, top: 0, zIndex: 2147483000 }}>
      {visible && (
        <>
          {mode !== "columns" && mode !== "box" && (
            <div
              aria-hidden
              className="pointer-events-none absolute border border-dashed border-violet-500/70"
              style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
            />
          )}
          {mode === "width" &&
            (["left", "right"] as const).map((side) => (
              <Grip
                key={side}
                x={side === "left" ? box.left : box.left + box.width}
                y={box.top + box.height / 2}
                shape="vertical"
                {...handleProps({ kind: side }, "Dra för att ändra bredden")}
              />
            ))}
          {mode === "height" && (
            <Grip
              x={box.left + box.width / 2}
              y={box.top + box.height}
              shape="horizontal"
              {...handleProps({ kind: "bottom" }, "Dra för att ändra höjden")}
            />
          )}
          {mode === "text" && (
            <Grip
              x={box.left + box.width}
              y={box.top + box.height}
              shape="corner"
              {...handleProps({ kind: "corner", prop: textProp }, "Dra för att ändra textstorleken")}
            />
          )}
          {mode === "columns" &&
            box.dividers.map((x, index) => (
              <Grip
                key={index}
                x={x}
                y={box.top + box.height / 2}
                shape="divider"
                {...handleProps({ kind: "divider", index }, "Dra för att ändra kolumnernas bredd")}
              />
            ))}
          {box.frame && (
            <BoxGrips
              frame={box.frame}
              position={withBoxDefaults((selected?.props as { bgBox?: object } | undefined)?.bgBox).position}
              // Keep clear of the content's own handles where they could overlap.
              avoidMiddle={mode === "width"}
              avoidCenter={mode === "height"}
              handleProps={handleProps}
            />
          )}
          {box.section && (
            <Grip
              x={box.section.left + box.section.width / 2}
              y={box.section.top + box.section.height}
              shape="horizontal"
              filled
              {...handleProps(
                { kind: "sectionHeight", prop: box.section.prop, unitProp: box.section.unitProp },
                "Dra för att ändra höjden",
              )}
            />
          )}
          {box.anchor && (
            <SpacingGrips
              anchor={box.anchor}
              spacing={withSpacingDefaults((selected?.props as { spacing?: Partial<Spacing> } | undefined)?.spacing)}
              // Keep clear of the handles at the bottom middle (height, box height).
              shiftBottom={mode === "height" || !!box.frame || !!box.section}
              dragging={!!readout}
              handleProps={handleProps}
            />
          )}
          {readout && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 rounded-md bg-zinc-950 px-2 py-1 text-xs font-semibold whitespace-nowrap text-white shadow"
              style={{ left: box.left + box.width / 2, top: Math.max(0, box.top - 30) }}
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

function BoxGrips({
  frame,
  position,
  avoidMiddle,
  avoidCenter,
  handleProps,
}: {
  frame: Rect;
  position: "left" | "center" | "right";
  avoidMiddle: boolean;
  avoidCenter: boolean;
  handleProps: (handle: Handle, title: string) => Omit<GripProps, "x" | "y" | "shape" | "filled">;
}) {
  // A box on the right grows to the left; otherwise to the right.
  const side = position === "right" ? "left" : "right";
  return (
    <>
      <Grip
        x={side === "right" ? frame.left + frame.width : frame.left}
        y={frame.top + frame.height * (avoidMiddle ? 0.25 : 0.5)}
        shape="vertical"
        filled
        {...handleProps({ kind: "boxWidth", side }, "Dra för att ändra rutans bredd")}
      />
      <Grip
        x={frame.left + frame.width * (avoidCenter ? 0.25 : 0.5)}
        y={frame.top + frame.height}
        shape="horizontal"
        filled
        {...handleProps({ kind: "boxHeight" }, "Dra för att ändra rutans höjd")}
      />
    </>
  );
}

/** The striped space above and below the block, and a ↕ pill on each edge. */
function SpacingGrips({
  anchor,
  spacing,
  shiftBottom,
  dragging,
  handleProps,
}: {
  anchor: Rect;
  spacing: Spacing;
  shiftBottom: boolean;
  dragging: boolean;
  handleProps: (handle: Handle, title: string) => Omit<GripProps, "x" | "y" | "shape" | "filled">;
}) {
  const center = anchor.left + anchor.width / 2;
  const stripes = "repeating-linear-gradient(45deg, rgb(139 92 246 / 0.28) 0 6px, rgb(139 92 246 / 0.1) 6px 12px)";
  const zones = [
    { key: "top", top: anchor.top, height: spacing.top },
    { key: "bottom", top: anchor.top + anchor.height - spacing.bottom, height: spacing.bottom },
  ];
  return (
    <>
      {zones.map(
        (zone) =>
          zone.height > 0 && (
            <div
              key={zone.key}
              aria-hidden
              className="pointer-events-none absolute flex items-center justify-center"
              style={{ left: anchor.left, top: zone.top, width: anchor.width, height: zone.height, background: stripes }}
            >
              {zone.height >= 18 && !dragging && (
                <span className="rounded bg-violet-600 px-1.5 text-[11px] leading-4 font-semibold text-white">
                  {zone.height} px
                </span>
              )}
            </div>
          ),
      )}
      <SpacingPill
        x={center}
        y={anchor.top + spacing.top}
        {...handleProps({ kind: "spaceTop" }, "Dra för att ändra avståndet ovanför")}
      />
      <SpacingPill
        x={shiftBottom ? center + 64 : center}
        y={anchor.top + anchor.height - spacing.bottom}
        {...handleProps({ kind: "spaceBottom" }, "Dra för att ändra avståndet under")}
      />
    </>
  );
}

function SpacingPill({ x, y, ...rest }: Omit<GripProps, "shape" | "filled">) {
  return (
    <span
      aria-label={rest.title}
      {...rest}
      style={{ left: x, top: y, touchAction: "none" }}
      className="absolute flex h-5 w-7 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize items-center justify-center rounded-full border-2 border-violet-600 bg-(--editor-surface) text-violet-700 shadow-md transition-transform hover:scale-125"
    >
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" />
      </svg>
    </span>
  );
}

const gripShapes = {
  vertical: "h-9 w-2.5 cursor-ew-resize rounded-full",
  horizontal: "h-2.5 w-9 cursor-ns-resize rounded-full",
  corner: "size-3.5 cursor-nwse-resize rounded-sm",
  divider: "h-12 w-2.5 cursor-col-resize rounded-full",
} as const;

type GripProps = {
  x: number;
  y: number;
  shape: keyof typeof gripShapes;
  /** Filled grips resize the background box, white ones the content. */
  filled?: boolean;
  title: string;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onClick: (event: React.MouseEvent) => void;
};

function Grip({ x, y, shape, filled, ...rest }: GripProps) {
  return (
    <span
      aria-label={rest.title}
      {...rest}
      style={{ left: x, top: y, touchAction: "none" }}
      className={`absolute -translate-x-1/2 -translate-y-1/2 border-2 border-violet-600 shadow-md transition-transform hover:scale-125 ${
        filled ? "bg-violet-600 ring-2 ring-white" : "bg-(--editor-surface)"
      } ${gripShapes[shape]}`}
    />
  );
}

function measure(doc: Document, id: string, mode: Mode, part: string | null): Box | null {
  const win = doc.defaultView;
  const wrapper = doc.querySelector(`[data-puck-component="${CSS.escape(id)}"]`);
  const target =
    (part && wrapper?.querySelector<HTMLElement>(`[data-part="${CSS.escape(part)}"]`)) ||
    wrapper?.querySelector<HTMLElement>("[data-resize-box]");
  if (!win || !target) return null;

  const rect = target.getBoundingClientRect();
  const boxElement = wrapper?.querySelector<HTMLElement>("[data-box]");
  const boxRect = boxElement?.getBoundingClientRect();
  const frame = boxElement && boxRect
    ? {
        left: boxRect.left + win.scrollX,
        top: boxRect.top + win.scrollY,
        width: boxRect.width,
        height: boxRect.height,
        room: contentWidth(boxElement.parentElement) ?? boxRect.width,
      }
    : null;
  const heightElement = wrapper?.querySelector<HTMLElement>("[data-resize-height]");
  const heightRect = heightElement?.getBoundingClientRect();
  const section = heightElement && heightRect
    ? {
        left: heightRect.left + win.scrollX,
        top: heightRect.top + win.scrollY,
        width: heightRect.width,
        height: heightRect.height,
        room: heightRect.width,
        prop: heightElement.dataset.resizeHeight ?? "",
        unitProp: heightElement.dataset.resizeUnit ?? "",
      }
    : null;
  // The block's own anchor: the first one in it (blocks inside a Grupp or
  // Kolumner have their own, further in).
  const anchorElement = wrapper?.querySelector<HTMLElement>("[data-anchor]");
  const anchorRect = anchorElement?.getBoundingClientRect();
  const anchor = anchorRect
    ? {
        left: anchorRect.left + win.scrollX,
        top: anchorRect.top + win.scrollY,
        width: anchorRect.width,
        height: anchorRect.height,
        room: anchorRect.width,
      }
    : null;
  const dividers: number[] = [];
  if (mode === "columns") {
    const columns = Array.from(target.children).map((child) => child.getBoundingClientRect());
    // Side by side only; on narrow screens the columns are stacked.
    if (columns.every((column, i) => i === 0 || column.left >= columns[i - 1].right - 1)) {
      for (let i = 0; i < columns.length - 1; i++) {
        dividers.push((columns[i].right + columns[i + 1].left) / 2 + win.scrollX);
      }
    }
  }
  return {
    id,
    left: rect.left + win.scrollX,
    top: rect.top + win.scrollY,
    width: rect.width,
    height: rect.height,
    room: contentWidth(target.parentElement) ?? rect.width,
    frame,
    section,
    anchor,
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

function sameBox(a: Box | null, b: Box | null) {
  if (!a || !b) return a === b;
  return (
    a.id === b.id &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5 &&
    a.room === b.room &&
    JSON.stringify(a.frame) === JSON.stringify(b.frame) &&
    JSON.stringify(a.section) === JSON.stringify(b.section) &&
    JSON.stringify(a.anchor) === JSON.stringify(b.anchor) &&
    a.dividers.join() === b.dividers.join()
  );
}

/** The props a drag by (dx, dy) leads to, and a label to show meanwhile. */
function dragResult(
  handle: Handle,
  dx: number,
  dy: number,
  start: Box,
  props: Record<string, unknown>,
  basePx: number | undefined,
): { patch: Record<string, unknown>; readout: string } {
  switch (handle.kind) {
    case "left":
    case "right": {
      // Images are centered, so both edges move: twice the pointer distance.
      const direction = handle.kind === "right" ? 1 : -1;
      const width = Math.round(clamp(start.width + 2 * direction * dx, 40, start.room));
      const fills = width >= start.room - 2;
      // Keep the unit that's chosen: pixels or % of the page width.
      if (props.widthUnit === "%") {
        const share = fills ? 100 : Math.max(1, Math.round((width / start.room) * 100));
        return { patch: { widthPx: share }, readout: `${share} %` };
      }
      return { patch: { widthPx: fills ? 0 : width }, readout: fills ? "Fyller bredden" : `${width} px` };
    }
    case "boxWidth": {
      if (!start.frame) return { patch: {}, readout: "" };
      const box = withBoxDefaults(props.bgBox as object | undefined);
      // A centered box grows on both sides, so twice the pointer distance.
      const factor = box.position === "center" ? 2 : 1;
      const direction = handle.side === "right" ? 1 : -1;
      const room = start.frame.room;
      const width = clamp(start.frame.width + factor * direction * dx, 60, room);
      if (width >= room - 2) return { patch: { bgBox: { ...box, width: 0 } }, readout: "Hela bredden" };
      // Keep the unit that's chosen: pixels or % of the screen (page) width.
      if (box.widthUnit === "%") {
        const share = Math.round((width / room) * 100);
        return { patch: { bgBox: { ...box, width: share } }, readout: `${share} % av skärmbredden` };
      }
      return { patch: { bgBox: { ...box, width: Math.round(width) } }, readout: `${Math.round(width)} px` };
    }
    case "sectionHeight": {
      if (!start.section) return { patch: {}, readout: "" };
      const pixels = clamp(start.section.height + dy, 120, 2000);
      // Keep the unit that's chosen: pixels or % of the screen height.
      if (props[handle.unitProp] === "vh") {
        const share = Math.round(clamp((pixels / start.screenHeight) * 100, 10, 200));
        return { patch: { [handle.prop]: share }, readout: `${share} % av skärmhöjden` };
      }
      return { patch: { [handle.prop]: Math.round(pixels) }, readout: `${Math.round(pixels)} px` };
    }
    case "boxHeight": {
      if (!start.frame) return { patch: {}, readout: "" };
      const box = withBoxDefaults(props.bgBox as object | undefined);
      const height = clamp(start.frame.height + dy, 0, 1200);
      if (box.heightUnit === "vh") {
        const share = Math.round(clamp((height / start.screenHeight) * 100, 0, 200));
        return { patch: { bgBox: { ...box, height: share } }, readout: `${share} % av skärmhöjden` };
      }
      return { patch: { bgBox: { ...box, height: Math.round(height) } }, readout: `${Math.round(height)} px` };
    }
    case "spaceTop":
    case "spaceBottom": {
      // Down is more space: the block's edge follows the pointer.
      const spacing = withSpacingDefaults(props.spacing as Partial<Spacing> | undefined);
      const side = handle.kind === "spaceTop" ? "top" : "bottom";
      const amount = clampSpacing(spacing[side] + dy);
      return {
        patch: { spacing: { ...spacing, [side]: amount } },
        readout: `${side === "top" ? "Ovanför" : "Under"}: ${amount} px`,
      };
    }
    case "bottom": {
      const height = Math.round(clamp(start.height + dy, 4, 800));
      return { patch: { height }, readout: `${height} px` };
    }
    case "corner": {
      // Scale along the diagonal, like resizing a text box in Canva.
      const typography = withTypographyDefaults(props[handle.prop] as object | undefined);
      const factor = 1 + (dx / start.width + dy / start.height) / 2;
      const { min, max } = TYPOGRAPHY_RANGES.size;
      const size = Math.round(clamp(typography.size * factor, min, max));
      return {
        patch: { [handle.prop]: { ...typography, size } },
        readout: basePx ? `${Math.round((basePx * size) / 100)} px` : `${size} %`,
      };
    }
    case "divider": {
      const fractions = columnFractions(
        props.count as number,
        props.ratio as ColumnsRatio | undefined,
        props.widths as number[] | undefined,
      );
      const total = fractions.reduce((sum, f) => sum + f, 0);
      const percents = fractions.map((f) => (f / total) * 100);
      const i = handle.index;
      const pair = percents[i] + percents[i + 1];
      const left = clamp(percents[i] + (dx / start.width) * 100, MIN_COLUMN_PERCENT, pair - MIN_COLUMN_PERCENT);
      percents[i] = left;
      percents[i + 1] = pair - left;
      const widths = percents.map((p) => Math.round(p * 10) / 10);
      return { patch: { widths }, readout: widths.map((w) => `${Math.round(w)} %`).join(" / ") };
    }
  }
}
