"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PackagePlus, Search } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonStyles } from "@/components/ui/PrimaryButton";
import { useMockQuery } from "@/hooks/useMockQuery";
import { listDonations, totalItems } from "@/services/donations";
import { categoryMeta, conditionMeta, donationStatusMeta } from "@/lib/status";
import { cn, formatDate, formatNumber, pluralize } from "@/lib/format";
import type { Donation, DonationStatus } from "@/types";

const filters: Array<{ label: string; value: "all" | DonationStatus }> = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Collected", value: "collected" },
  { label: "In transit", value: "in_transit" },
  { label: "Delivered", value: "delivered" },
  { label: "Cancelled", value: "cancelled" },
];

export default function AdminDonationsPage() {
  const query = useMockQuery(listDonations);
  const [filter, setFilter] = useState<"all" | DonationStatus>("all");
  const [search, setSearch] = useState("");

  const donations = query.data ?? [];
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return donations.filter((donation) => {
      const matchesStatus = filter === "all" || donation.status === filter;
      const matchesSearch =
        term.length === 0 ||
        donation.id.toLowerCase().includes(term) ||
        donation.donorName.toLowerCase().includes(term) ||
        donation.collectionCenter.toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [donations, filter, search]);

  const columns: DataTableColumn<Donation>[] = [
    {
      key: "id",
      header: "Donation",
      render: (donation) => (
        <div>
          <p className="font-medium text-navy">{donation.id}</p>
          <p className="text-[11.5px] text-ink-soft">{formatDate(donation.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "donor",
      header: "Donor",
      render: (donation) => (
        <div>
          <p className="text-navy">{donation.donorName}</p>
          <p className="max-w-[190px] truncate text-[11.5px] text-ink-soft">{donation.notes}</p>
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (donation) => (
        <div>
          <p className="text-navy">
            {formatNumber(donation.quantity)}{" "}
            {pluralize(donation.quantity, categoryMeta[donation.category].label).toLowerCase()}
          </p>
          <p className="text-[11.5px] text-ink-soft">{conditionMeta[donation.condition].label}</p>
        </div>
      ),
    },
    {
      key: "center",
      header: "Collection center",
      hideOnMobile: true,
      render: (donation) => <span className="text-[12.5px]">{donation.collectionCenter}</span>,
    },
    {
      key: "shelter",
      header: "Destination",
      hideOnMobile: true,
      render: (donation) =>
        donation.shelterName ? (
          <span className="text-[12.5px] text-navy">{donation.shelterName}</span>
        ) : (
          <span className="text-[12px] text-ink-soft">Awaiting allocation</span>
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
  ];

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Donations"
        description="Every registered donation, from intake to shelter handover. Only administrators see the full list."
        actions={
          <Link href="/donor" className={buttonStyles("secondary", "sm")}>
            <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Donor view
          </Link>
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="Registered donations" value={query.status === "loading" ? "—" : donations.length} icon={PackagePlus} isLoading={query.status === "loading"} hint="Season to date" accent="winter" />
        <DashboardCard label="Items registered" value={query.status === "loading" ? "—" : formatNumber(totalItems(donations))} icon={PackagePlus} isLoading={query.status === "loading"} hint="Blankets, jackets and sweaters" accent="navy" />
        <DashboardCard label="Awaiting collection" value={query.status === "loading" ? "—" : donations.filter((item) => item.status === "pending").length} icon={PackagePlus} isLoading={query.status === "loading"} hint="Drop-off not completed" accent="accent" />
        <DashboardCard label="Delivered items" value={query.status === "loading" ? "—" : formatNumber(donations.filter((item) => item.status === "delivered").reduce((sum, item) => sum + item.quantity, 0))} icon={PackagePlus} isLoading={query.status === "loading"} hint="Confirmed by shelters" accent="success" />
      </section>

      <SectionCard
        title="Donation register"
        description={`${visible.length} of ${donations.length} donations shown`}
        bodyClassName="p-0"
        action={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search donor, ID or center"
              aria-label="Search donations"
              className="w-[220px] rounded-lg border border-navy-200 bg-white py-1.5 pl-8 pr-2.5 text-[12px] text-navy placeholder:text-ink-soft/70 focus:border-winter-500 focus:outline-none focus:ring-2 focus:ring-winter-200"
            />
          </div>
        }
      >
        <div className="flex flex-wrap gap-1.5 border-b border-navy-100 px-5 py-3">
          {filters.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              aria-pressed={filter === option.value}
              className={cn(
                "rounded-full px-3 py-1.5 text-[12px] font-medium transition",
                filter === option.value
                  ? "bg-navy text-white"
                  : "bg-navy-50 text-ink-muted hover:bg-navy-100 hover:text-navy",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <DataTable
          columns={columns}
          rows={visible}
          getRowKey={(donation) => donation.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="All donations"
          emptyTitle="No donations match"
          emptyDescription="Change the filter or clear the search to see more donations."
        />
      </SectionCard>

      <p className="text-[11.5px] text-ink-soft">
        Sample data. In production these rows come from DynamoDB through API Gateway.
      </p>
    </>
  );
}
