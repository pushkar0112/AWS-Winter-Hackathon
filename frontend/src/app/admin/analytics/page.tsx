"use client";

import { useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Gauge,
  MapPin,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMockQuery } from "@/hooks/useMockQuery";
import { getAnalytics } from "@/services/analytics";
import { formatNumber } from "@/lib/format";
import type { AnalyticsReport } from "@/types";

const RANGES = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

function BarRow({ label, value, max }: { label: string; value: number; max: number }) {
  const width = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-ink-muted">{label}</span>
        <span className="font-semibold text-navy">{formatNumber(value)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-navy-100">
        <div className="h-full rounded-full bg-winter-500" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const [preset, setPreset] = useState("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const query = useMockQuery(async () => {
    return getAnalytics(
      preset === "custom" ? "custom" : preset,
      preset === "custom" ? customStart : undefined,
      preset === "custom" ? customEnd : undefined,
    );
  });

  const data: AnalyticsReport | null = query.data;
  const isLoading = query.status === "loading" || !data;

  const maxDonation = data
    ? Math.max(...data.donationsOverTime.map((point) => point.donationQuantity), 1)
    : 1;
  const maxCategory = data
    ? Math.max(...data.donationsByCategory.map((item) => item.quantity), 1)
    : 1;
  const maxShelter = data
    ? Math.max(...data.shelterRankings.map((item) => item.deliveredQuantity), 1)
    : 1;

  return (
    <>
      <PageHeader
        eyebrow="Intelligence"
        title="Impact analytics"
        description="Live metrics derived from donation, request, inventory and delivery records."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {RANGES.map((range) => (
          <button
            key={range.value}
            type="button"
            onClick={() => setPreset(range.value)}
            className={`rounded-md border px-3 py-1.5 text-[12px] font-medium ${
              preset === range.value
                ? "border-winter-500 bg-winter-50 text-winter-700"
                : "border-navy-100 bg-white text-ink-muted hover:bg-navy-50"
            }`}
          >
            {range.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPreset("custom")}
          className={`rounded-md border px-3 py-1.5 text-[12px] font-medium ${
            preset === "custom"
              ? "border-winter-500 bg-winter-50 text-winter-700"
              : "border-navy-100 bg-white text-ink-muted hover:bg-navy-50"
          }`}
        >
          Custom range
        </button>
        {preset === "custom" ? (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(event) => setCustomStart(event.target.value)}
              className="rounded-md border border-navy-100 px-2 py-1 text-[12px]"
            />
            <span className="text-[12px] text-ink-muted">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(event) => setCustomEnd(event.target.value)}
              className="rounded-md border border-navy-100 px-2 py-1 text-[12px]"
            />
            <button
              type="button"
              onClick={() => query.reload()}
              className="rounded-md border border-navy-100 bg-white px-3 py-1.5 text-[12px] font-medium text-navy hover:bg-navy-50"
            >
              Apply
            </button>
          </div>
        ) : null}
      </div>

      {query.status === "error" ? (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-danger-100 bg-danger-50 p-4" role="alert">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-danger-600" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium text-danger-700">Analytics did not load</p>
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

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard
          label="Total donations"
          value={isLoading ? "—" : formatNumber(data!.metrics.totalDonations ?? 0)}
          icon={TrendingUp}
          hint="Non-cancelled records"
          isLoading={isLoading}
        />
        <DashboardCard
          label="Items donated"
          value={isLoading ? "—" : formatNumber(data!.metrics.totalDonatedQuantity ?? 0)}
          icon={BarChart3}
          hint="By quantity"
          isLoading={isLoading}
        />
        <DashboardCard
          label="Items distributed"
          value={isLoading ? "—" : formatNumber(data!.metrics.totalDistributedQuantity ?? 0)}
          icon={CheckCircle2}
          hint="Confirmed handovers"
          isLoading={isLoading}
        />
        <DashboardCard
          label="Delivery success"
          value={isLoading ? "—" : `${data!.metrics.deliverySuccessRate ?? 0}%`}
          icon={Gauge}
          hint="Delivered vs total"
          isLoading={isLoading}
        />
      </section>

      <section className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard
          label="Total requests"
          value={isLoading ? "—" : formatNumber(data!.metrics.totalRequests ?? 0)}
          icon={Clock}
          hint="In selected range"
          isLoading={isLoading}
        />
        <DashboardCard
          label="Pending requests"
          value={isLoading ? "—" : formatNumber(data!.metrics.pendingRequests ?? 0)}
          icon={Clock}
          hint="Awaiting review"
          isLoading={isLoading}
        />
        <DashboardCard
          label="Shelters supported"
          value={isLoading ? "—" : formatNumber(data!.metrics.uniqueSheltersSupported ?? 0)}
          icon={MapPin}
          hint="Unique shelters"
          isLoading={isLoading}
        />
        <DashboardCard
          label="Beneficiaries reached"
          value={isLoading ? "—" : formatNumber(data!.metrics.verifiedBeneficiariesReached ?? 0)}
          icon={ShieldCheck}
          hint="Shelter occupants"
          isLoading={isLoading}
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <SectionCard title="Donations over time" description="Daily donated quantity in the selected range.">
          {isLoading ? (
            <LoadingState label="Loading trend" />
          ) : data!.donationsOverTime.length === 0 ? (
            <EmptyState title="No donation data" description="No donations fall in this range." compact />
          ) : (
            <div className="space-y-2">
              {data!.donationsOverTime
                .filter((point) => point.donationQuantity > 0)
                .map((point) => (
                  <BarRow key={point.date} label={point.date} value={point.donationQuantity} max={maxDonation} />
                ))}
              {data!.donationsOverTime.every((point) => point.donationQuantity === 0) ? (
                <EmptyState title="No donation data" description="No donations fall in this range." compact />
              ) : null}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Donations by item type" description="Quantity by category.">
          {isLoading ? (
            <LoadingState label="Loading categories" />
          ) : data!.donationsByCategory.length === 0 ? (
            <EmptyState title="No category data" description="No donations in this range." compact />
          ) : (
            <div className="space-y-2">
              {data!.donationsByCategory.map((item) => (
                <BarRow key={item.category} label={item.category} value={item.quantity} max={maxCategory} />
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <SectionCard title="Request status counts" description="Requests in the selected range.">
          {isLoading ? (
            <LoadingState label="Loading requests" />
          ) : (
            <div className="space-y-2">
              {Object.entries(data!.requestStatusCounts).map(([status, count]) => (
                <BarRow key={status} label={status} value={count} max={Math.max(...Object.values(data!.requestStatusCounts), 1)} />
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Urgency distribution" description="Requests by urgency.">
          {isLoading ? (
            <LoadingState label="Loading urgency" />
          ) : data!.urgencyDistribution.length === 0 ? (
            <EmptyState title="No urgency data" description="No requests in this range." compact />
          ) : (
            <div className="space-y-2">
              {data!.urgencyDistribution.map((item) => (
                <BarRow
                  key={item.urgency}
                  label={item.urgency}
                  value={item.count}
                  max={Math.max(...data!.urgencyDistribution.map((entry) => entry.count), 1)}
                />
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <SectionCard title="Inventory breakdown" description="Available, reserved and distributed stock.">
          {isLoading ? (
            <LoadingState label="Loading inventory" />
          ) : data!.inventoryBreakdown.length === 0 ? (
            <EmptyState title="No inventory" description="No inventory rows exist." compact />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr>
                    <th className="table-head px-3 py-2 text-left font-semibold">Center</th>
                    <th className="table-head px-3 py-2 text-left font-semibold">Category</th>
                    <th className="table-head px-3 py-2 text-right font-semibold">Available</th>
                    <th className="table-head px-3 py-2 text-right font-semibold">Reserved</th>
                    <th className="table-head px-3 py-2 text-right font-semibold">Distributed</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.inventoryBreakdown.map((row, index) => (
                    <tr key={`${row.center}-${row.category}-${index}`} className="border-t border-navy-100/80">
                      <td className="px-3 py-2 text-navy">{row.center}</td>
                      <td className="px-3 py-2 text-ink-muted">{row.category}</td>
                      <td className="px-3 py-2 text-right text-ink-muted">{formatNumber(row.available)}</td>
                      <td className="px-3 py-2 text-right text-ink-muted">{formatNumber(row.reserved)}</td>
                      <td className="px-3 py-2 text-right text-ink-muted">{formatNumber(row.distributed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Shelter support rankings" description="Shelters by delivered quantity.">
          {isLoading ? (
            <LoadingState label="Loading rankings" />
          ) : data!.shelterRankings.length === 0 ? (
            <EmptyState title="No shelter data" description="No fulfilled requests yet." compact />
          ) : (
            <div className="space-y-2">
              {data!.shelterRankings.map((item) => (
                <BarRow key={item.shelterId} label={item.name} value={item.deliveredQuantity} max={maxShelter} />
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <SectionCard title="Delivery performance" description="Delivery outcomes in the selected range.">
          {isLoading ? (
            <LoadingState label="Loading deliveries" />
          ) : (
            <div className="space-y-2">
              <BarRow label="Total" value={data!.deliveryPerformance.total} max={Math.max(data!.deliveryPerformance.total, 1)} />
              <BarRow label="Delivered" value={data!.deliveryPerformance.delivered} max={Math.max(data!.deliveryPerformance.total, 1)} />
              <BarRow label="Delayed" value={data!.deliveryPerformance.delayed} max={Math.max(data!.deliveryPerformance.total, 1)} />
              <BarRow label="Scheduled" value={data!.deliveryPerformance.scheduled} max={Math.max(data!.deliveryPerformance.total, 1)} />
              <BarRow label="In transit" value={data!.deliveryPerformance.inTransit} max={Math.max(data!.deliveryPerformance.total, 1)} />
              <p className="pt-2 text-[12px] text-ink-muted">
                Average completion: {data!.deliveryPerformance.averageCompletionDays} days
              </p>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Geographic distribution" description="Shelter locations and activity.">
          {isLoading ? (
            <LoadingState label="Loading map" />
          ) : !data!.geographicAvailable ? (
            <EmptyState
              title="Location data unavailable"
              description="Shelter coordinates are not available, so the map cannot be shown."
              compact
            />
          ) : (
            <ul className="space-y-2">
              {data!.geographic.map((point) => (
                <li key={point.id} className="flex items-center justify-between text-[12.5px]">
                  <span className="text-navy">{point.name}</span>
                  <span className="text-ink-muted">
                    {point.latitude.toFixed(3)}, {point.longitude.toFixed(3)} · {formatNumber(point.value)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </>
  );
}
