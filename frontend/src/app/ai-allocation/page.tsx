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
import { useMockQuery } from "@/hooks/useMockQuery";
import {
  averageMatchScore,
  decideRecommendation,
  generateRecommendations,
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
  const [rejectReason, setRejectReason] = useState("");
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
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
      const quantity =
        status === "approved"
          ? quantityDrafts[recommendation.id] ?? recommendation.recommendedQuantity ?? recommendation.quantity
          : undefined;
      const updated = await decideRecommendation(
        recommendation.id,
        status,
        quantity,
        rejectReason,
      );
      setRecommendations((current) =>
        (current ?? query.data?.recommendations ?? []).map((item) =>
          item.id === updated.id ? updated : item,
        ),
      );
      setMessage(
        status === "approved"
          ? `${recommendation.id} approved: ${quantity ?? recommendation.recommendedQuantity ?? recommendation.quantity ?? 0} items reserved for ${recommendation.shelterName}.`
          : `${recommendation.id} rejected. Stock stays at ${recommendation.inventoryCenter}.`,
      );
      setRejecting(null);
      setRejectReason("");
      await query.reload();
      setRecommendations(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The recommendation could not be updated.");
    } finally {
      setBusyId(null);
    }
  };

  const generate = async () => {
    setIsGenerating(true);
    setMessage(null);
    try {
      const generated = await generateRecommendations();
      setMessage(`${generated.length} recommendation(s) generated.`);
      await query.reload();
      setRecommendations(null);
    } finally {
      setIsGenerating(false);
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void generate()}
              disabled={isGenerating}
              className="rounded-lg bg-navy px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-navy-700 disabled:opacity-60"
            >
              {isGenerating ? "Generating..." : "Generate recommendations"}
            </button>
            <Link href="/admin/deliveries" className="text-[12.5px] font-medium text-winter-700 hover:text-winter-600">
              Go to deliveries
            </Link>
          </div>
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
              description="Generate matches from open shelter requests and available stock."
              icon={Sparkles}
            />
          ) : (
            items.map((recommendation) => (
              <div key={recommendation.id} className="space-y-2">
                {recommendation.status === "pending" ? (
                  <div className="flex items-center gap-2 text-[12px] text-ink-muted">
                    <label htmlFor={`qty-${recommendation.id}`}>Approve quantity</label>
                    <input
                      id={`qty-${recommendation.id}`}
                      type="number"
                      min={1}
                      max={recommendation.recommendedQuantity ?? recommendation.quantity}
                      value={quantityDrafts[recommendation.id] ?? recommendation.recommendedQuantity ?? recommendation.quantity}
                      onChange={(event) =>
                        setQuantityDrafts((current) => ({
                          ...current,
                          [recommendation.id]: Number(event.target.value),
                        }))
                      }
                      className="w-20 rounded border border-navy-200 px-2 py-1 text-navy"
                    />
                  </div>
                ) : null}
                <AIRecommendationCard
                  recommendation={recommendation}
                  onApprove={() => void decide(recommendation, "approved")}
                  onReject={() => {
                    setRejecting(recommendation);
                    setRejectReason("");
                  }}
                  isProcessing={busyId === recommendation.id}
                />
              </div>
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

      {rejecting ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-navy">Reject this recommendation?</h3>
            <p className="mt-1 text-[12.5px] text-ink-muted">
              {rejecting.recommendedQuantity ?? rejecting.quantity ?? 0} items will stay at {rejecting.inventoryCenter} and will not be reserved for {rejecting.shelterName}.
            </p>
            <label className="mt-3 block text-[12px] font-medium text-navy" htmlFor="reject-reason">
              Reason
            </label>
            <textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              rows={3}
              className="mt-1 w-full rounded border border-navy-200 px-3 py-2 text-[12.5px] text-navy"
              placeholder="Explain why this recommendation is rejected."
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className="rounded-lg border border-navy-200 px-3.5 py-2 text-[12.5px] font-medium text-navy"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void decide(rejecting, "rejected")}
                disabled={busyId !== null || !rejectReason.trim()}
                className="rounded-lg bg-accent-600 px-3.5 py-2 text-[12.5px] font-medium text-white disabled:opacity-60"
              >
                Reject match
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
