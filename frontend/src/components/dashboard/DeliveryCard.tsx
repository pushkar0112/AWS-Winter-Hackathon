"use client";

import { ArrowRight, Clock, Route } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { categoryMeta, taskStatusMeta, urgencyMeta } from "@/lib/status";
import { formatNumber, pluralize } from "@/lib/format";

interface DeliveryCardProps {
  task: {
    id: string;
    title: string;
    category: keyof typeof categoryMeta;
    quantity: number;
    pickupCenter: string;
    pickupAddress: string;
    shelterName: string;
    shelterAddress: string;
    window: string;
    distanceKm: number;
    status: keyof typeof taskStatusMeta;
    priority: keyof typeof urgencyMeta;
  };
  actionLabel?: string;
  onAction?: () => void;
  isActionLoading?: boolean;
  actionDisabled?: boolean;
  footnote?: string;
}

export function DeliveryCard({
  task,
  actionLabel,
  onAction,
  isActionLoading = false,
  actionDisabled = false,
  footnote,
}: DeliveryCardProps) {
  const status = taskStatusMeta[task.status];
  const urgency = urgencyMeta[task.priority];

  return (
    <article className="flex h-full flex-col rounded-xl border border-navy-100 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-navy-50 px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted">
            {task.id}
          </span>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <StatusBadge tone={urgency.tone}>{urgency.label}</StatusBadge>
      </div>

      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-navy">{task.title}</h3>
      <p className="mt-1 text-xs text-ink-soft">
        {formatNumber(task.quantity)} {pluralize(task.quantity, categoryMeta[task.category].label).toLowerCase()} ·{" "}
        {task.distanceKm} km route
      </p>

      <div className="mt-4 flex-1 rounded-lg border border-navy-100 bg-navy-50/40 p-3.5">
        <div className="flex gap-3">
          <div className="flex flex-col items-center pt-1">
            <span className="h-2 w-2 rounded-full border-2 border-winter-500 bg-white" aria-hidden="true" />
            <span className="my-1 h-8 w-px border-l border-dashed border-navy-300" aria-hidden="true" />
            <span className="h-2 w-2 rounded-full bg-accent-400" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">Pickup</p>
              <p className="truncate text-[13px] font-medium text-navy">{task.pickupCenter}</p>
              <p className="truncate text-[11.5px] text-ink-muted">{task.pickupAddress}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">Destination</p>
              <p className="truncate text-[13px] font-medium text-navy">{task.shelterName}</p>
              <p className="truncate text-[11.5px] text-ink-muted">{task.shelterAddress}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
          {task.window}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Route className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
          {task.distanceKm} km
        </span>
      </div>

      {onAction && actionLabel ? (
        <PrimaryButton
          className="mt-4"
          fullWidth
          size="sm"
          variant={task.status === "claimed" ? "secondary" : "primary"}
          onClick={onAction}
          isLoading={isActionLoading}
          disabled={actionDisabled}
          iconRight={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {actionLabel}
        </PrimaryButton>
      ) : null}

      {footnote ? <p className="mt-2 text-center text-[11px] text-ink-soft">{footnote}</p> : null}
    </article>
  );
}
