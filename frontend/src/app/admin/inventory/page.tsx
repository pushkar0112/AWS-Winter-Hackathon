"use client";

import { Boxes, Shirt, Layers, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { ProgressBar } from "@/components/dashboard/ProgressBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useMockQuery } from "@/hooks/useMockQuery";
import { inventoryTotals, listInventory } from "@/services/shelters";
import { categoryMeta } from "@/lib/status";
import { formatNumber } from "@/lib/format";
import type { InventoryRow } from "@/types";

const lowStockThreshold = 40;

export default function AdminInventoryPage() {
  const query = useMockQuery(listInventory);
  const rows = query.data ?? [];
  const categories = ["blanket", "jacket", "sweater"] as const;

  const columns: DataTableColumn<InventoryRow>[] = [
    {
      key: "category",
      header: "Item",
      render: (row) => (
        <span className="font-medium text-navy">{categoryMeta[row.category].plural}</span>
      ),
    },
    { key: "center", header: "Collection center", render: (row) => row.center },
    {
      key: "available",
      header: "Available",
      align: "right",
      render: (row) => (
        <span className="font-medium text-navy">{formatNumber(row.available)}</span>
      ),
    },
    {
      key: "reserved",
      header: "Reserved",
      align: "right",
      hideOnMobile: true,
      render: (row) => formatNumber(row.reserved),
    },
    {
      key: "distributed",
      header: "Distributed",
      align: "right",
      hideOnMobile: true,
      render: (row) => formatNumber(row.distributed),
    },
    {
      key: "stock",
      header: "Stock level",
      align: "right",
      render: (row) => {
        const total = row.available + row.reserved + row.distributed;
        const ratio = Math.round((row.available / Math.max(total, 1)) * 100);
        return (
          <div className="flex items-center justify-end gap-2">
            {row.available < lowStockThreshold ? (
              <StatusBadge tone="warning">Low</StatusBadge>
            ) : (
              <StatusBadge tone="success">Healthy</StatusBadge>
            )}
            <ProgressBar
              value={ratio}
              tone={row.available < lowStockThreshold ? "danger" : "winter"}
              label={`${row.center} ${categoryMeta[row.category].plural} stock`}
              className="w-20"
            />
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        description="Stock on hand at each collection center. Available and reserved units are kept apart so promises match reality."
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="Blankets available" value={query.status === "loading" ? "—" : inventoryTotals(rows, "blanket").available} icon={Boxes} hint="Across 3 hubs" accent="navy" isLoading={query.status === "loading"} />
        <DashboardCard label="Jackets available" value={query.status === "loading" ? "—" : inventoryTotals(rows, "jacket").available} icon={Shirt} hint="Across 3 hubs" accent="accent" isLoading={query.status === "loading"} />
        <DashboardCard label="Sweaters available" value={query.status === "loading" ? "—" : inventoryTotals(rows, "sweater").available} icon={Layers} hint="Across 3 hubs" accent="winter" isLoading={query.status === "loading"} />
        <DashboardCard label="Reserved for requests" value={query.status === "loading" ? "—" : inventoryTotals(rows).reserved} icon={TrendingUp} hint="Committed to approved requests" accent="success" isLoading={query.status === "loading"} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {categories.map((category) => {
          const totals = inventoryTotals(rows, category);
          const total = totals.available + totals.reserved + totals.distributed;
          return (
            <div key={category} className="card-surface p-5">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-semibold text-navy">{categoryMeta[category].plural}</p>
                <span className="text-[11px] text-ink-soft">{formatNumber(total)} handled</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-winter-50 py-2">
                  <p className="text-[17px] font-semibold text-winter-700">{formatNumber(totals.available)}</p>
                  <p className="text-[10px] uppercase tracking-wide text-winter-600/80">Available</p>
                </div>
                <div className="rounded-lg bg-accent-50 py-2">
                  <p className="text-[17px] font-semibold text-accent-600">{formatNumber(totals.reserved)}</p>
                  <p className="text-[10px] uppercase tracking-wide text-accent-600/80">Reserved</p>
                </div>
                <div className="rounded-lg bg-success-50 py-2">
                  <p className="text-[17px] font-semibold text-success-700">{formatNumber(totals.distributed)}</p>
                  <p className="text-[10px] uppercase tracking-wide text-success-700/80">Delivered</p>
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between text-[11px] text-ink-soft">
                  <span>Share of received stock still available</span>
                  <span className="font-medium text-navy">
                    {Math.round((totals.available / Math.max(total, 1)) * 100)}%
                  </span>
                </div>
                <ProgressBar value={totals.available} max={Math.max(total, 1)} label={`${categoryMeta[category].plural} availability`} className="mt-1.5" />
              </div>
            </div>
          );
        })}
      </div>

      <SectionCard
        title="Stock by collection center"
        description="Rows below the low-stock threshold of 40 available units are flagged."
        bodyClassName="p-0"
        action={<StatusBadge tone="warning">2 low-stock lines</StatusBadge>}
      >
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="Inventory by collection center"
          emptyTitle="No inventory records"
          emptyDescription="Add a collection center to start tracking stock."
        />
      </SectionCard>
    </>
  );
}
