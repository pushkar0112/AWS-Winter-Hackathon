"use client";

import { useState } from "react";
import Link from "next/link";
import { Boxes, Info, Sparkles, Target, Waves } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { AIRecommendationCard } from "@/components/dashboard/AIRecommendationCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useMockQuery } from "@/hooks/useMockQuery";
import {
  averageMatchScore,
  decideRecommendation,
  listRecommendations,
} from "@/services/aiAllocation";
import { inventoryTotals, listInventory, listRequests } from "@/services/shelters";
import { categoryMeta, urgencyMeta } from "@/lib/status";
import { formatDate, formatNumber, pluralize } from "@/lib/format";
import type { Recommendation } from "@/types";

export default function AiAllocationPage() {
  const query = useMockQuery(async () => {
    const [recommendations, inventory, requests] = await Promise.all([
      listRecommendations(),
      listInventory(),
      listRequests(),
    ]);
    return { recommendations, inventory, requests };
  });

  const [recommendations, setRecommendations] = useState<Recommendation[] | null>(null);
  const [rejecting, setRejecting] = useState<Recommendation | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const items = recommendations ?? query.data?.recommendations ?? [];
  const pending = items.filter((item) => item.status === "pending");
  const totals = query.data ? inventoryTotals(query.data.inventory) : { available: 0, reserved: 0, distributed: 0 };
  const needs = (query.data?.requests ?? []).filter(
    (request) => request.status === "pending" || request.status === "approved",
  );

  const decide = async (recommendation: Recommendation, status: "approved" | "rejected") => {
    setBusyId(recommendation.id);
    setMessage(null);
    try {
      const updated = await decideRecommendation(recommendation.id, status);
      setRecommendations((current) =>
        (current ?? query.data?.recommendations ?? []).map((item) =>
          item.id === updated.id ? updated : item,
        ),
      );
      setMessage(
        status === "approved"
          ? `${recommendation.id} approved: ${recommendation.quantity} items reserved for ${recommendation.shelterName}. Dispatch it from the deliveries page.`
          : `${recommendation.id} rejected. Stock stays at ${recommendation.inventoryCenter}.`,
      );
      setRejecting(null);
    } finally {
      setBusyId(null);
    }
  };

  const inventoryRows = query.data?.inventory ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Intelligence"
        title="AI allocation review"
        description="Suggested matches between available stock and shelter needs. A coordinator makes the final call."
        actions={
          <Link href="/admin/deliveries" className="text-[12.5px] font-medium text-winter-700 hover:text-winter-600">
            Go to deliveries
          </Link>
        }
      />

      <div className="flex items-start gap-3 rounded-xl border border-accent-200 bg-accent-50 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" aria-hidden="true" />
        <div className="text-[12.5px] leading-relaxed text-accent-600">
          <p className="font-semibold text-navy">Simulated recommendations. No AI model is connected.</p>
          <p className="mt-0.5">
            This screen mirrors the payload Amazon Bedrock will return in a later phase: inventory
            source, shelter, quantity, priority, match score and a written reason. Approve and reject
            actions only change local demo state.
          </p>
        </div>
      </div>

      {message ? (
        <p className="rounded-xl border border-success-100 bg-success-50 px-4 py-3 text-[12.5px] leading-relaxed text-success-700" role="status">
          {message}
        </p>
      ) : null}

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="Available inventory" value={query.status === "loading" ? "—" : formatNumber(totals.available)} icon={Boxes} hint="Across three collection hubs" accent="winter" isLoading={query.status === "loading"} />
        <DashboardCard label="Open shelter needs" value={query.status === "loading" ? "—" : needs.length} icon={Target} hint="Pending or approved requests" accent="navy" isLoading={query.status === "loading"} />
        <DashboardCard label="Matches to review" value={query.status === "loading" ? "—" : pending.length} icon={Sparkles} hint="Simulated suggestions" accent="accent" isLoading={query.status === "loading"} />
        <DashboardCard label="Average match score" value={query.status === "loading" ? "—" : `${averageMatchScore(items)}%`} icon={Waves} hint="Based on urgency, distance and fit" accent="success" isLoading={query.status === "loading"} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-navy">Recommended allocations</h2>
              <p className="text-[12px] text-ink-soft">Ranked by match score. Critical needs are listed first.</p>
            </div>
            <span className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-ink-muted">
              {pending.length} awaiting review
            </span>
          </div>

          {query.status === "loading" ? (
            <LoadingState variant="cards" rows={2} label="Loading recommendations" />
          ) : query.status === "error" ? (
            <EmptyState
              title="Recommendations did not load"
              description={query.error ?? "Try again."}
              action={
                <button
                  type="button"
                  onClick={query.reload}
                  className="rounded-lg border border-navy-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-navy"
                >
                  Try again
                </button>
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="No recommendations"
              description="New matches appear when shelter requests and stock are available."
              icon={Sparkles}
            />
          ) : (
            items.map((recommendation) => (
              <AIRecommendationCard
                key={recommendation.id}
                recommendation={recommendation}
                onApprove={() => void decide(recommendation, "approved")}
                onReject={() => setRejecting(recommendation)}
                isProcessing={busyId === recommendation.id}
              />
            ))
          )}
        </div>

        <div className="space-y-6">
          <SectionCard
            title="Available inventory"
            description="Stock that can be allocated right now."
            bodyClassName="p-0"
          >
            {query.status === "loading" ? (
              <div className="p-5">
                <LoadingState variant="list" rows={4} label="Loading inventory" />
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {inventoryRows.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <div>
                      <p className="text-[12px] font-medium text-navy">{categoryMeta[row.category].plural}</p>
                      <p className="text-[10.5px] text-ink-soft">{row.center}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[13px] font-semibold text-navy">{formatNumber(row.available)}</p>
                      <p className="text-[10px] text-ink-soft">{row.reserved} reserved</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Shelter requirements"
            description="Open needs, highest urgency first."
            bodyClassName="p-0"
          >
            {query.status === "loading" ? (
              <div className="p-5">
                <LoadingState variant="list" rows={4} label="Loading requirements" />
              </div>
            ) : needs.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No open requirements" description="Every request is fulfilled or closed." compact />
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {needs
                  .slice()
                  .sort(
                    (a, b) =>
                      ["critical", "high", "medium", "low"].indexOf(a.urgency) -
                      ["critical", "high", "medium", "low"].indexOf(b.urgency),
                  )
                  .map((request) => (
                    <li key={request.id} className="px-5 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-medium text-navy">{request.shelterName}</p>
                          <p className="text-[11px] text-ink-soft">
                            {request.quantity}{" "}
                            {pluralize(request.quantity, categoryMeta[request.category].label).toLowerCase()} · by{" "}
                            {formatDate(request.neededBy)}
                          </p>
                        </div>
                        <StatusBadge tone={urgencyMeta[request.urgency].tone}>
                          {urgencyMeta[request.urgency].label}
                        </StatusBadge>
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="How this will work" description="Planned Bedrock flow, for reference.">
            <ol className="space-y-3">
              {[
                "A Lambda reads open requests and available inventory from DynamoDB.",
                "Request and stock records go to Amazon Bedrock with an allocation prompt.",
                "The model returns ranked matches with a score and written reasons.",
                "Coordinators approve or reject. Approved matches become delivery tasks.",
              ].map((step, index) => (
                <li key={step} className="flex gap-2.5 text-[12px] leading-relaxed text-ink-muted">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-navy text-[10px] font-semibold text-white">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>
      </div>

      <ConfirmationDialog
        open={rejecting !== null}
        title="Reject this recommendation?"
        description={
          rejecting
            ? `${rejecting.quantity} ${pluralize(rejecting.quantity, categoryMeta[rejecting.category].label).toLowerCase()} will stay at ${rejecting.inventoryCenter} and will not be reserved for ${rejecting.shelterName}.`
            : ""
        }
        confirmLabel="Reject match"
        tone="danger"
        isConfirming={busyId !== null}
        onConfirm={() => (rejecting ? void decide(rejecting, "rejected") : undefined)}
        onClose={() => setRejecting(null)}
      />
    </>
  );
}
