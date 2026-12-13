import { cn } from "@/lib/format";

type LoadingVariant = "table" | "cards" | "list" | "panel";

interface LoadingStateProps {
  label?: string;
  variant?: LoadingVariant;
  rows?: number;
  className?: string;
}

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-navy-100/80", className)} />;
}

export function LoadingState({
  label = "Loading",
  variant = "panel",
  rows = 5,
  className,
}: LoadingStateProps) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className={cn("w-full", className)}>
      <span className="sr-only">{label}</span>

      {variant === "table" ? (
        <div className="space-y-3">
          <Bar className="h-9 w-full" />
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="flex items-center gap-4 px-1">
              <Bar className="h-4 w-1/4" />
              <Bar className="h-4 w-1/5" />
              <Bar className="h-4 w-1/6" />
              <Bar className="ml-auto h-4 w-16" />
            </div>
          ))}
        </div>
      ) : null}

      {variant === "cards" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="card-surface space-y-4 p-5">
              <Bar className="h-4 w-24" />
              <Bar className="h-8 w-16" />
              <Bar className="h-3 w-full" />
              <Bar className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : null}

      {variant === "list" ? (
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-lg border border-navy-100 p-3">
              <Bar className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bar className="h-3.5 w-2/5" />
                <Bar className="h-3 w-3/5" />
              </div>
              <Bar className="h-6 w-16" />
            </div>
          ))}
        </div>
      ) : null}

      {variant === "panel" ? (
        <div className="space-y-3">
          <Bar className="h-4 w-1/3" />
          <Bar className="h-3 w-full" />
          <Bar className="h-3 w-5/6" />
          <Bar className="h-3 w-2/3" />
        </div>
      ) : null}
    </div>
  );
}
