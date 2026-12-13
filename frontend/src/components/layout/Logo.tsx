import Link from "next/link";
import { cn } from "@/lib/format";

interface LogoProps {
  variant?: "light" | "dark";
  href?: string;
  showTagline?: boolean;
  className?: string;
}

export function Logo({ variant = "light", href = "/", showTagline = false, className }: LogoProps) {
  const isLight = variant === "light";

  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 rounded-lg", className)}
      aria-label="Blanket Run home"
    >
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-xl shadow-sm",
          isLight ? "bg-navy text-white" : "bg-white/10 text-white ring-1 ring-white/15",
        )}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none">
          <path
            d="M4 8.4 12 4l8 4.4v7.2L12 20l-8-4.4V8.4Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="m4 8.4 8 4.4 8-4.4M12 12.8V20"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="16.5" cy="9.6" r="1.35" className="fill-accent" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-[17px] font-semibold tracking-[-0.01em]",
            isLight ? "text-navy" : "text-white",
          )}
        >
          Blanket<span className={isLight ? "text-winter-500" : "text-accent"}>Run</span>
        </span>
        {showTagline ? (
          <span
            className={cn(
              "mt-1 text-[10px] font-medium uppercase tracking-[0.14em]",
              isLight ? "text-ink-soft" : "text-white/50",
            )}
          >
            Winter relief
          </span>
        ) : null}
      </span>
    </Link>
  );
}
