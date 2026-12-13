"use client";

import { MapPin, Star, Truck, Users } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useMockQuery } from "@/hooks/useMockQuery";
import { listVolunteers } from "@/services/volunteers";
import { formatDate } from "@/lib/format";
import type { BadgeTone } from "@/lib/status";
import type { Volunteer } from "@/types";

const statusMeta: Record<Volunteer["status"], { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  on_delivery: { label: "On delivery", tone: "accent" },
  offline: { label: "Offline", tone: "neutral" },
};

export default function AdminVolunteersPage() {
  const query = useMockQuery(listVolunteers);
  const volunteers = query.data ?? [];

  const columns: DataTableColumn<Volunteer>[] = [
    {
      key: "name",
      header: "Volunteer",
      render: (volunteer) => (
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-winter-50 text-[11px] font-semibold text-winter-700">
            {volunteer.name
              .split(" ")
              .map((part) => part[0])
              .join("")}
          </span>
          <div>
            <p className="font-medium text-navy">{volunteer.name}</p>
            <p className="flex items-center gap-1 text-[11.5px] text-ink-soft">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {volunteer.city}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (volunteer) => {
        const meta = statusMeta[volunteer.status];
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
    {
      key: "active",
      header: "Active tasks",
      align: "center",
      render: (volunteer) => <span className="font-medium text-navy">{volunteer.activeTasks}</span>,
    },
    {
      key: "completed",
      header: "Deliveries",
      align: "right",
      render: (volunteer) => volunteer.completedDeliveries,
    },
    {
      key: "rating",
      header: "Reliability",
      align: "right",
      hideOnMobile: true,
      render: (volunteer) => (
        <span className="inline-flex items-center gap-1 text-navy">
          <Star className="h-3.5 w-3.5 text-accent-400" aria-hidden="true" />
          {(4.5 + (volunteer.completedDeliveries % 5) / 10).toFixed(1)}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      align: "right",
      hideOnMobile: true,
      render: (volunteer) => formatDate(volunteer.joinedAt),
    },
  ];

  const onDelivery = volunteers.filter((volunteer) => volunteer.status === "on_delivery").length;

  return (
    <>
      <PageHeader
        eyebrow="Network"
        title="Volunteers"
        description="Drivers and route volunteers across the region. Task assignment happens from the volunteer dashboard."
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="Registered volunteers" value={query.status === "loading" ? "—" : volunteers.length} icon={Users} hint="Season roster" accent="winter" isLoading={query.status === "loading"} />
        <DashboardCard label="On delivery now" value={query.status === "loading" ? "—" : onDelivery} icon={Truck} hint="Active routes" accent="accent" isLoading={query.status === "loading"} />
        <DashboardCard label="Active tasks" value={query.status === "loading" ? "—" : volunteers.reduce((sum, volunteer) => sum + volunteer.activeTasks, 0)} icon={MapPin} hint="Claimed, not delivered" accent="navy" isLoading={query.status === "loading"} />
        <DashboardCard label="Deliveries completed" value={query.status === "loading" ? "—" : volunteers.reduce((sum, volunteer) => sum + volunteer.completedDeliveries, 0)} icon={Star} hint="All time in this demo" accent="success" isLoading={query.status === "loading"} />
      </section>

      <SectionCard title="Volunteer roster" description="Reliability is a sample score based on on-time handovers." bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={volunteers}
          getRowKey={(volunteer) => volunteer.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="Volunteer roster"
          emptyTitle="No volunteers yet"
          emptyDescription="Volunteers appear here after they register."
        />
      </SectionCard>
    </>
  );
}
