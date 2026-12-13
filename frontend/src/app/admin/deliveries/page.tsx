"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Clock, Route, Truck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useMockQuery } from "@/hooks/useMockQuery";
import { listDeliveries } from "@/services/volunteers";
import { deliveryStatusMeta } from "@/lib/status";
import { cn, formatDate } from "@/lib/format";
import type { Delivery } from "@/types";

const tabs = ["all", "scheduled", "in_transit", "delivered", "delayed"] as const;
type Tab = (typeof tabs)[number];

const tabLabels: Record<Tab, string> = {
  all: "All",
  scheduled: "Scheduled",
  in_transit: "In transit",
  delivered: "Delivered",
  delayed: "Delayed",
};

export default function AdminDeliveriesPage() {
  const query = useMockQuery(listDeliveries);
  const [tab, setTab] = useState<Tab>("all");
  const deliveries = query.data ?? [];
  const visible = useMemo(
    () => (tab === "all" ? deliveries : deliveries.filter((delivery) => delivery.status === tab)),
    [deliveries, tab],
  );

  const columns: DataTableColumn<Delivery>[] = [
    {
      key: "reference",
      header: "Route",
      render: (delivery) => (
        <div>
          <p className="font-mono font-medium text-navy">{delivery.reference}</p>
          <p className="text-[11.5px] text-ink-soft">{delivery.id}</p>
        </div>
      ),
    },
    {
      key: "shelter",
      header: "Destination",
      render: (delivery) => (
        <div>
          <p className="text-navy">{delivery.shelterName}</p>
          <p className="text-[11.5px] text-ink-soft">{delivery.items}</p>
        </div>
      ),
    },
    {
      key: "volunteer",
      header: "Volunteer",
      hideOnMobile: true,
      render: (delivery) => delivery.volunteerName,
    },
    {
      key: "scheduled",
      header: "Scheduled",
      hideOnMobile: true,
      render: (delivery) => formatDate(delivery.scheduledFor),
    },
    {
      key: "status",
      header: "Status",
      render: (delivery) => {
        const meta = deliveryStatusMeta[delivery.status];
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
    {
      key: "completed",
      header: "Completed",
      align: "right",
      hideOnMobile: true,
      render: (delivery) => (
        <span className="text-[11.5px]">{delivery.completedAt ?? "—"}</span>
      ),
    },
  ];

  const inTransit = deliveries.filter((delivery) => delivery.status === "in_transit").length;
  const delivered = deliveries.filter((delivery) => delivery.status === "delivered").length;

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Deliveries"
        description="Route status from pickup to shelter sign-off. A delivery is complete only when the shelter confirms."
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="Routes in this view" value={query.status === "loading" ? "—" : deliveries.length} icon={Route} hint="Last 7 days" accent="winter" isLoading={query.status === "loading"} />
        <DashboardCard label="In transit" value={query.status === "loading" ? "—" : inTransit} icon={Truck} hint="Moving now" accent="accent" isLoading={query.status === "loading"} />
        <DashboardCard label="Delivered" value={query.status === "loading" ? "—" : delivered} icon={CheckCircle2} hint="Signed off by shelter" accent="success" isLoading={query.status === "loading"} />
        <DashboardCard label="Delayed" value={query.status === "loading" ? "—" : deliveries.filter((delivery) => delivery.status === "delayed").length} icon={Clock} hint="Needs a rescheduled route" accent="danger" isLoading={query.status === "loading"} />
      </section>

      <SectionCard title="Route log" description="Newest routes first." bodyClassName="p-0">
        <div className="flex flex-wrap gap-1.5 border-b border-navy-100 px-5 py-3">
          {tabs.map((option) => {
            const count = option === "all" ? deliveries.length : deliveries.filter((delivery) => delivery.status === option).length;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setTab(option)}
                aria-pressed={tab === option}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[12px] font-medium transition",
                  tab === option ? "bg-navy text-white" : "bg-navy-50 text-ink-muted hover:bg-navy-100 hover:text-navy",
                )}
              >
                {tabLabels[option]}
                <span className={cn("ml-1.5", tab === option ? "text-white/70" : "text-ink-soft")}>{count}</span>
              </button>
            );
          })}
        </div>
        <DataTable
          columns={columns}
          rows={visible}
          getRowKey={(delivery) => delivery.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="Delivery route log"
          emptyTitle="No routes in this view"
          emptyDescription="Claimed volunteer tasks appear here once a route is scheduled."
        />
      </SectionCard>
    </>
  );
}
