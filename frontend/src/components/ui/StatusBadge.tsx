import type { ReactNode } from "react";
import type { BadgeTone } from "@/lib/status";
import { cn } from "@/lib/format";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-navy-50 text-ink-muted ring-navy-100",
  info: "bg-winter-50 text-winter-700 ring-winter-200",
  success: "bg-success-50 text-success-700 ring-success-100",
  warning: "bg-warning-50 text-warning ring-warning-100",
  danger: "bg-danger-50 text-danger-700 ring-danger-100",
  accent: "bg-accent-50 text-accent-600 ring-accent-100",
};

interface StatusBadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  withDot?: boolean;
}

export function StatusBadge({ children, tone = "neutral", className, withDot = false }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {withDot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
