import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/format";

type CardAccent = "navy" | "winter" | "accent" | "success" | "danger";

const accentStyles: Record<CardAccent, { icon: string; bar: string }> = {
  navy: { icon: "bg-navy-50 text-navy-700", bar: "bg-navy-300" },
  winter: { icon: "bg-winter-50 text-winter-600", bar: "bg-winter-300" },
  accent: { icon: "bg-accent-50 text-accent-600", bar: "bg-accent-300" },
  success: { icon: "bg-success-50 text-success-700", bar: "bg-success" },
  danger: { icon: "bg-danger-50 text-danger-600", bar: "bg-danger" },
};

interface DashboardCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  hint?: string;
  trend?: { direction: "up" | "down"; value: string };
  accent?: CardAccent;
  isLoading?: boolean;
}

export function DashboardCard({
  label,
  value,
  icon: Icon,
  hint,
  trend,
  accent = "winter",
  isLoading = false,
}: DashboardCardProps) {
  const styles = accentStyles[accent];

  if (isLoading) {
    return (
      <div className="card-surface p-5">
        <div className="h-9 w-9 animate-pulse rounded-lg bg-navy-100" />
        <div className="mt-4 h-7 w-16 animate-pulse rounded bg-navy-100" />
        <div className="mt-2 h-3 w-24 animate-pulse rounded bg-navy-100" />
      </div>
    );
  }

  return (
    <div className="card-surface group relative overflow-hidden p-5">
      <span className={cn("absolute inset-x-0 top-0 h-0.5 opacity-70", styles.bar)} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <span className={cn("grid h-9 w-9 place-items-center rounded-lg", styles.icon)}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        {trend ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              trend.direction === "up"
                ? "bg-success-50 text-success-700"
                : "bg-danger-50 text-danger-700",
            )}
          >
            {trend.direction === "up" ? (
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
            )}
            {trend.value}
          </span>
        ) : null}
      </div>
      <p className="mt-4 text-[26px] font-semibold leading-none tracking-[-0.02em] text-navy">
        {typeof value === "number" ? value.toLocaleString("en-US") : value}
      </p>
      <p className="mt-1.5 text-[13px] font-medium text-ink-muted">{label}</p>
      {hint ? <p className="mt-2 text-xs text-ink-soft">{hint}</p> : null}
    </div>
  );
}
