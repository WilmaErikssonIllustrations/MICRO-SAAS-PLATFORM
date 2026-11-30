import type { ButtonHTMLAttributes, ReactNode } from "react";

// Icon-only buttons on the dashboard and /admin. The label is the tooltip
// and what screen readers say.

export const ICONS = {
  // A door with an arrow going out.
  signOut: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </>
  ),
  check: <path d="M5 12l5 5 9-11" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
} satisfies Record<string, ReactNode>;

export function IconButton({
  label,
  icon,
  tone = "default",
  ...props
}: {
  label: string;
  icon: ReactNode;
  tone?: "default" | "danger" | "done";
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const tones = {
    default: "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10",
    danger: "border-transparent text-red-300 hover:bg-red-500/10",
    done: "border-green-400/30 bg-green-500/10 text-green-300",
  };
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={`flex size-8 shrink-0 items-center justify-center rounded-md border ${tones[tone]}`}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {icon}
      </svg>
    </button>
  );
}
