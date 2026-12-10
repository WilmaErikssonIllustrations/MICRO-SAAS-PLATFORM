import type { ReactNode } from "react";

// Icons shared by the editor's menus and the handles on the canvas, so the
// same setting always has the same picture. Drawn as 24×24 line icons in
// the editor's style (currentColor, so they follow the theme).

/** Avstånd: two edges with an arrow pushing them apart. */
export const SPACE_ICON: ReactNode = <path d="M4 3h16M4 21h16M12 7v10M9 9.5 12 7l3 2.5M9 14.5 12 17l3-2.5" />;

/** Storlek: arrows out to two corners. */
export const SIZE_ICON: ReactNode = <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />;

/** Textstorlek: a big and a small T. */
export const TEXT_SIZE_ICON: ReactNode = <path d="M3 7V5h11v2M8.5 5v14M6.5 19h4M14 12v-1h7v1M17.5 11v8M16 19h3" />;

/** Mallar (templates): a page with a picture and text blocks. */
export const TEMPLATE_ICON: ReactNode = (
  <>
    <rect x="3" y="3" width="18" height="18" rx="2.5" />
    <path d="M3 9h18M9 21V9" />
    <path d="M12.5 13h5M12.5 16.5h3.5" />
  </>
);

export function LineIcon({
  children,
  size = 16,
  strokeWidth = 2,
  className,
}: {
  children: ReactNode;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {children}
    </svg>
  );
}
