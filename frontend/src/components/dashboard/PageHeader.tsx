import type { ReactNode } from "react";
import { FlaskConical } from "lucide-react";

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  showSampleData?: boolean;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  showSampleData = true,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 border-b border-navy-100 pb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-winter-600">
            {eyebrow}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-navy">
            {title}
          </h1>
          {showSampleData ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-accent-200 bg-accent-50 px-2 py-0.5 text-[11px] font-medium text-accent-600">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Sample data
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
