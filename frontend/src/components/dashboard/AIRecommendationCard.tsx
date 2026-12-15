"use client";

import { ArrowRight, Check, ShieldAlert, Sparkles, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { categoryMeta, recommendationStatusMeta, urgencyMeta } from "@/lib/status";
import { cn, formatNumber, pluralize } from "@/lib/format";
import type { Recommendation } from "@/types";

interface AIRecommendationCardProps {
  recommendation: Recommendation;
  onApprove?: () => void;
  onReject?: () => void;
  isProcessing?: boolean;
}

function MatchRing({ score }: { score: number }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 90 ? "#2E8F65" : score >= 80 ? "#477DA8" : "#E18B34";

  return (
    <div className="relative grid h-14 w-14 place-items-center" aria-label={`Match score ${score} out of 100`}>
      <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
        <circle cx="28" cy="28" r={radius} fill="none" stroke="#E3EAF1" strokeWidth="4" />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-[13px] font-semibold text-navy">{score}</span>
    </div>
  );
}

export function AIRecommendationCard({
  recommendation,
  onApprove,
  onReject,
  isProcessing = false,
}: AIRecommendationCardProps) {
  const category = categoryMeta[recommendation.category];
  const urgency = urgencyMeta[recommendation.urgency];
  const status = recommendationStatusMeta[recommendation.status];
  const quantity = recommendation.approvedQuantity ?? recommendation.recommendedQuantity ?? recommendation.quantity ?? 0;
  const score = recommendation.priorityScore ?? recommendation.matchScore ?? 0;
  const decided = recommendation.status !== "pending";

  return (
    <article
      className={cn(
        "rounded-xl border bg-white p-5 transition-shadow",
        decided ? "border-navy-100 bg-navy-50/20" : "border-navy-100 shadow-card hover:shadow-lifted",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <MatchRing score={score} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] font-semibold text-navy">{recommendation.id}</p>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </div>
            <p className="mt-1 text-[15px] font-semibold leading-snug text-navy">
              {formatNumber(quantity)} {pluralize(quantity, category.label).toLowerCase()} to{" "}
              {recommendation.shelterName}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
              From {recommendation.inventoryCenter}
              <ArrowRight className="h-3 w-3 text-ink-soft" aria-hidden="true" />
              {recommendation.distanceKm} km · about {recommendation.etaHours} h
            </p>
          </div>
        </div>
        <StatusBadge tone={urgency.tone}>{urgency.label} priority</StatusBadge>
      </div>

      <div className="mt-4 rounded-lg border border-navy-100 bg-navy-50/50 p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-winter-700">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Why this match
        </p>
        {recommendation.explanation ? (
          <p className="mt-2 text-[12.5px] leading-relaxed text-ink-muted">{recommendation.explanation}</p>
        ) : null}
        <ul className="mt-2 space-y-1.5">
          {recommendation.reasons.map((reason) => (
            <li key={reason} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-muted">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
              {reason}
            </li>
          ))}
        </ul>
        {recommendation.warnings && recommendation.warnings.length > 0 ? (
          <ul className="mt-2 space-y-1 text-[11.5px] text-accent-600">
            {recommendation.warnings.map((warning) => (
              <li key={warning}>Warning: {warning}</li>
            ))}
          </ul>
        ) : null}
        {recommendation.missingInformation && recommendation.missingInformation.length > 0 ? (
          <p className="mt-2 text-[11px] text-ink-soft">
            Missing data: {recommendation.missingInformation.join(", ")}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[11px] text-ink-soft">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Simulated recommendation. A coordinator decides.
        </p>

        {decided ? (
          <p className="text-[12px] font-medium text-ink-muted">
            {recommendation.status === "approved"
              ? "Queued for dispatch after approval."
              : "Rejected. Inventory stays at the hub."}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <PrimaryButton
              variant="secondary"
              size="sm"
              icon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onReject}
              disabled={isProcessing}
            >
              Reject
            </PrimaryButton>
            <PrimaryButton
              size="sm"
              icon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onApprove}
              isLoading={isProcessing}
            >
              Approve match
            </PrimaryButton>
          </div>
        )}
      </div>
    </article>
  );
}
