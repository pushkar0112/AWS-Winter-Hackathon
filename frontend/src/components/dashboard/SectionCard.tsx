import type { ReactNode } from "react";
import { cn } from "@/lib/format";

interface SectionCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
  icon?: ReactNode;
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  id,
  icon,
}: SectionCardProps) {
  return (
    <section id={id} className={cn("card-surface overflow-hidden", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-navy-100 px-5 py-4">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? <span className="mt-0.5 text-winter-600">{icon}</span> : null}
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-tight text-navy">{title}</h2>
            {description ? (
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">{description}</p>
            ) : null}
          </div>
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      <div className={cn("px-5 py-5", bodyClassName)}>{children}</div>
    </section>
  );
}
