"use client";

import { useSyncExternalStore } from "react";

// Which part of a block (e.g. the Hero's title, see `data-part` in
// components/page-blocks/blocks.tsx) was last clicked in the preview, so
// the side panel can show that part's settings.

export type ActivePart = { id: string; part: string };

export const PART_LABELS: Record<string, string> = { title: "Rubrik", subtitle: "Underrubrik", cta: "Knapp", submit: "Knapp" };

let current: ActivePart | null = null;
const listeners = new Set<() => void>();

export function setActivePart(next: ActivePart | null) {
  if (current?.id === next?.id && current?.part === next?.part) return;
  current = next;
  listeners.forEach((listener) => listener());
}

export function useActivePart() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null,
  );
}

/**
 * The block and part under a click in the preview (part null if none).
 * Before a block is selected, Puck's wrapper takes the click instead of
 * what's inside it, so the part is then found by where the click landed
 * (`point`, client coordinates in the preview).
 */
export function partAt(
  target: Element | null,
  point?: { x: number; y: number },
): { id: string | null; part: string | null } {
  const block = target?.closest("[data-puck-component]");
  const id = block?.getAttribute("data-puck-component") ?? null;
  // Only a part of this block, not of a block nested inside it.
  const ownPart = (element: Element | null | undefined) =>
    element && element.closest("[data-puck-component]") === block ? element : null;
  let partElement = ownPart(target?.closest("[data-part]"));
  if (!partElement && block && point) {
    for (const element of block.querySelectorAll("[data-part]")) {
      const r = element.getBoundingClientRect();
      if (ownPart(element) && point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom) {
        partElement = element;
      }
    }
  }
  return { id, part: partElement?.getAttribute("data-part") ?? null };
}
