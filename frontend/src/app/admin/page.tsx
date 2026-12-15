"use client";

import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  HeartHandshake,
  PackageCheck,
  Shirt,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { DonationTrendChart } from "@/components/dashboard/DonationTrendChart";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/dashboard/ProgressBar";
import { buttonStyles } from "@/components/ui/PrimaryButton";
import { useMockQuery } from "@/hooks/useMockQuery";
import { listDonations } from "@/services/donations";
import { listInventory, inventoryTotals, listShelters, listRequests } from "@/services/shelters";
import { listDeliveries } from "@/services/volunteers";
import { listRecommendations } from "@/services/aiAllocation";
import { getDonationTrend } from "@/services/analytics";
import { categoryMeta, donationStatusMeta, deliveryStatusMeta, urgencyMeta } from "@/lib/status";
import { formatDate, formatNumber, pluralize } from "@/lib/format";
import type { Donation } from "@/types";

export default function AdminOverviewPage() {
  const query = useMockQuery(async () => {
    const [donations, inventory, shelters, requests, deliveries, recommendations, trend] =
      await Promise.all([
        listDonations(),
        listInventory(),
        listShelters(),
        listRequests(),
        listDeliveries(),
        listRecommendations(),
        getDonationTrend(),
      ]);
    return { donations, inventory, shelters, requests, deliveries, recommendations, trend };
  });

  const data = query.data;
  const isLoading = query.status === "loading" || !data;

  const blanketTotals = data ? inventoryTotals(data.inventory, "blanket") : { available: 0, reserved: 0, distributed: 0 };
  const jacketTotals = data ? inventoryTotals(data.inventory, "jacket") : { available: 0, reserved: 0, distributed: 0 };
  const pendingRequests = data ? data.requests.filter((request) => request.status === "pending").length : 0;
  const completedDeliveries = data ? data.deliveries.filter((delivery) => delivery.status === "delivered").length : 0;
  const criticalRequests = data
    ? data.requests
        .filter((request) => request.status === "pending" || request.status === "approved")
        .sort((a, b) => ["critical", "high", "medium", "low"].indexOf(a.urgency) - ["critical", "high", "medium", "low"].indexOf(b.urgency))
    : [];
  const topRecommendations = data ? data.recommendations.filter((item) => item.status === "pending").slice(0, 3) : [];
  const recentDonations = data ? data.donations.slice(0, 5) : [];
  const recentDeliveries = data ? data.deliveries.slice(0, 5) : [];

  const donationColumns: DataTableColumn<Donation>[] = [
    {
      key: "id",
      header: "Donation",
      render: (donation) => (
        <div>
          <p className="font-medium text-navy">{donation.id}</p>
          <p className="text-[11.5px] text-ink-soft">{donation.donorName}</p>
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (donation) => (
        <span className="text-navy">
          {formatNumber(donation.quantity)}{" "}
          <span className="text-ink-muted">
            {pluralize(donation.quantity, categoryMeta[donation.category].label).toLowerCase()}
          </span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (donation) => {
        const meta = donationStatusMeta[donation.status];
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
    {
      key: "date",
      header: "Received",
      align: "right",
      hideOnMobile: true,
      render: (donation) => <span className="text-[12px]">{formatDate(donation.createdAt)}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Relief operations overview"
        description="Live picture of donations, stock, shelter demand and volunteer deliveries for the 2026 winter season."
        actions={
          <>
            <Link href="/admin/donations" className={buttonStyles("secondary", "sm")}>
              View donations
            </Link>
            <Link href="/ai-allocation" className={buttonStyles("primary", "sm")}>
              Review allocations
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {query.status === "error" ? (
        <div className="flex items-start gap-3 rounded-xl border border-danger-100 bg-danger-50 p-4" role="alert">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-danger-600" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium text-danger-700">Dashboard data did not load</p>
            <p className="mt-0.5 text-danger-600">{query.error}</p>
            <button
              type="button"
              onClick={query.reload}
              className="mt-2 rounded-md border border-danger-200 bg-white px-3 py-1.5 text-xs font-medium text-danger-700 hover:bg-danger-50"
            >
              Try again
            </button>
          </div>
        </div>
      ) : null}

      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <DashboardCard label="Total donations" value={isLoading ? "—" : data.donations.length} icon={HeartHandshake} hint="Registered this season" isLoading={isLoading} accent="winter" />
        <DashboardCard label="Available blankets" value={isLoading ? "—" : blanketTotals.available} icon={Boxes} hint={`${blanketTotals.reserved} reserved for requests`} trend={{ direction: "up", value: "+18%" }} isLoading={isLoading} accent="navy" />
        <DashboardCard label="Available jackets" value={isLoading ? "—" : jacketTotals.available} icon={Shirt} hint={`${jacketTotals.reserved} reserved for requests`} trend={{ direction: "up", value: "+9%" }} isLoading={isLoading} accent="accent" />
        <DashboardCard label="Active shelters" value={isLoading ? "—" : data.shelters.length} icon={ClipboardList} hint="Two at high priority" isLoading={isLoading} accent="success" />
        <DashboardCard label="Pending requests" value={isLoading ? "—" : pendingRequests} icon={Truck} hint="Awaiting allocation review" isLoading={isLoading} accent="danger" />
        <DashboardCard label="Completed deliveries" value={isLoading ? "—" : completedDeliveries} icon={PackageCheck} hint="Confirmed by shelters" isLoading={isLoading} accent="success" />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <SectionCard
          title="Donation trends"
          description="Items received by category, May to December 2026."
          action={<span className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-ink-muted">Sample data</span>}
        >
          {isLoading ? (
            <div className="space-y-3">
              <div className="h-4 w-28 animate-pulse rounded bg-navy-100" />
              <div className="h-56 w-full animate-pulse rounded-lg bg-navy-100/70" />
            </div>
          ) : (
            <DonationTrendChart data={data.trend} />
          )}
        </SectionCard>

        <SectionCard
          title="AI allocation panel"
          description="Simulated matches waiting for a coordinator."
          action={
            <Link href="/ai-allocation" className="text-[12px] font-medium text-winter-700 hover:text-winter-600">
              Review all
            </Link>
          }
          bodyClassName="p-4"
        >
          {isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((key) => (
                <div key={key} className="h-20 animate-pulse rounded-lg bg-navy-100/70" />
              ))}
            </div>
          ) : topRecommendations.length === 0 ? (
            <EmptyState
              title="No matches waiting"
              description="Approve or reject the current suggestions to clear the queue."
              compact
            />
          ) : (
            <ul className="space-y-2.5">
              {topRecommendations.map((recommendation) => {
                const urgency = urgencyMeta[recommendation.urgency];
                return (
                  <li key={recommendation.id} className="rounded-lg border border-navy-100 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12.5px] font-medium text-navy">
                        {recommendation.recommendedQuantity ?? recommendation.quantity ?? 0} {pluralize(recommendation.recommendedQuantity ?? recommendation.quantity ?? 0, categoryMeta[recommendation.category].label).toLowerCase()} → {recommendation.shelterName}
                      </p>
                      <StatusBadge tone={urgency.tone}>{urgency.label}</StatusBadge>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <ProgressBar value={recommendation.priorityScore ?? recommendation.matchScore ?? 0} label={`${recommendation.id} match score`} tone="winter" className="flex-1" />
                      <span className="text-[11px] font-semibold text-navy">{Math.round(recommendation.priorityScore ?? recommendation.matchScore ?? 0)}%</span>
                    </div>
                    <p className="mt-1.5 text-[10.5px] text-ink-soft">
                      {recommendation.id} · simulated · {recommendation.distanceKm} km
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 rounded-md bg-accent-50 px-2.5 py-2 text-[10.5px] leading-relaxed text-accent-600">
            AI is not connected in this build. Recommendations are generated from sample data.
          </p>
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <SectionCard
          title="Recent donations"
          description="Latest intake across all collection centers."
          action={
            <Link href="/admin/donations" className="text-[12px] font-medium text-winter-700 hover:text-winter-600">
              All donations
            </Link>
          }
          bodyClassName="p-0"
        >
          <DataTable
            columns={donationColumns}
            rows={recentDonations}
            getRowKey={(donation) => donation.id}
            isLoading={isLoading}
            error={query.error}
            emptyTitle="No donations yet"
            emptyDescription="New donations appear here after a donor registers items."
          />
        </SectionCard>

        <div className="space-y-6">
          <SectionCard
            title="Critical shelter requests"
            description="Open needs sorted by urgency."
            action={
              <Link href="/admin/requests" className="text-[12px] font-medium text-winter-700 hover:text-winter-600">
                Manage
              </Link>
            }
            bodyClassName="p-0"
          >
            {isLoading ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="h-14 animate-pulse rounded-lg bg-navy-100/70" />
                ))}
              </div>
            ) : criticalRequests.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No open requests" description="Every approved request has been fulfilled." compact />
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {criticalRequests.slice(0, 4).map((request) => {
                  const urgency = urgencyMeta[request.urgency];
                  return (
                    <li key={request.id} className="flex items-center gap-3 px-5 py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-navy">{request.shelterName}</p>
                        <p className="text-[11.5px] text-ink-muted">
                          {request.quantity} {pluralize(request.quantity, categoryMeta[request.category].label).toLowerCase()} · needed {formatDate(request.neededBy)}
                        </p>
                      </div>
                      <StatusBadge tone={urgency.tone}>{urgency.label}</StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Recent delivery activity"
            description="Status of the newest routes."
            action={
              <Link href="/admin/deliveries" className="text-[12px] font-medium text-winter-700 hover:text-winter-600">
                All deliveries
              </Link>
            }
            bodyClassName="p-0"
          >
            {isLoading ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="h-12 animate-pulse rounded-lg bg-navy-100/70" />
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {recentDeliveries.map((delivery) => {
                  const meta = deliveryStatusMeta[delivery.status];
                  return (
                    <li key={delivery.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="font-mono text-[11px] font-medium text-ink-muted">{delivery.reference}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-medium text-navy">{delivery.shelterName}</p>
                        <p className="text-[11px] text-ink-soft">{delivery.items} · {delivery.volunteerName}</p>
                      </div>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </>
  );
}
