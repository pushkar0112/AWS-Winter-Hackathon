import { cn } from "@/lib/format";

type ProgressTone = "winter" | "success" | "accent" | "danger" | "navy";

const tones: Record<ProgressTone, string> = {
  winter: "bg-winter-500",
  success: "bg-success",
  accent: "bg-accent-400",
  danger: "bg-danger",
  navy: "bg-navy-700",
};

interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: ProgressTone;
  label: string;
  className?: string;
}

export function ProgressBar({ value, max = 100, tone = "winter", label, className }: ProgressBarProps) {
  const percent = Math.min(100, Math.round((value / Math.max(max, 1)) * 100));

  return (
    <div className={className}>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-navy-100"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className={cn("h-full rounded-full transition-all", tones[tone])} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
