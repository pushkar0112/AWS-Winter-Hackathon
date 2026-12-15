"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  HeartHandshake,
  ImageIcon,
  MapPin,
  Package,
  Truck,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { DonationForm } from "@/components/forms/DonationForm";
import { DonationImagesDialog } from "@/components/donations/DonationImagesDialog";
import { useMockQuery } from "@/hooks/useMockQuery";
import {
  createDonation,
  listCollectionCenters,
  listDonationsByDonor,
  totalItems,
  uploadDonationPhotos,
} from "@/services/donations";
import { demoDonor, collectionCenters } from "@/data/demo";
import { categoryMeta, conditionMeta, donationStatusMeta } from "@/lib/status";
import { cn, formatDate, formatNumber, pluralize } from "@/lib/format";
import type { Donation, DonationStatus, NewDonationInput } from "@/types";

const journey: Array<{ status: DonationStatus; label: string; icon: typeof Clock }> = [
  { status: "pending", label: "Registered", icon: Clock },
  { status: "collected", label: "Collected", icon: Package },
  { status: "in_transit", label: "In transit", icon: Truck },
  { status: "delivered", label: "Delivered", icon: CheckCircle2 },
];

const statusIndex: Record<DonationStatus, number> = {
  pending: 0,
  submitted: 0,
  approved: 0,
  received: 0,
  verified: 0,
  inventory_available: 0,
  collected: 1,
  in_transit: 2,
  delivered: 3,
  rejected: -1,
  cancelled: -1,
};

export default function DonorDashboardPage() {
  const query = useMockQuery(async () => {
    const [donations, centers] = await Promise.all([
      listDonationsByDonor(demoDonor.id),
      listCollectionCenters(),
    ]);
    return { donations, centers };
  });

  const [donations, setDonations] = useState<Donation[] | null>(null);
  const [viewingImages, setViewingImages] = useState<Donation | null>(null);
  const rows = donations ?? query.data?.donations ?? [];
  const centers = query.data?.centers ?? collectionCenters;

  const handleCreate = async (
    input: NewDonationInput,
    files: File[],
    onProgress: (fraction: number) => void,
  ) => {
    const created = await createDonation(input, { id: demoDonor.id, name: demoDonor.name });

    // The donation exists before any photo is uploaded, so a failed upload
    // never loses the donation itself.
    if (files.length === 0) {
      setDonations((current) => [created, ...(current ?? query.data?.donations ?? [])]);
      return;
    }

    try {
      const withPhotos = await uploadDonationPhotos(created.id, files, onProgress);
      setDonations((current) => [withPhotos, ...(current ?? query.data?.donations ?? [])]);
    } catch (cause) {
      setDonations((current) => [created, ...(current ?? query.data?.donations ?? [])]);
      throw cause;
    }
  };

  const activeDonation = useMemo(
    () => rows.find((donation) => donation.status !== "delivered" && donation.status !== "cancelled") ?? rows[0],
    [rows],
  );

  const columns: DataTableColumn<Donation>[] = [
    {
      key: "id",
      header: "Reference",
      render: (donation) => (
        <div>
          <p className="font-medium text-navy">{donation.id}</p>
          <p className="text-[11.5px] text-ink-soft">{formatDate(donation.createdAt)}</p>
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
          <span className="text-[12px] text-ink-soft">Not allocated yet</span>
        ),
    },
    {
      key: "photos",
      header: "Photos",
      align: "center",
      hideOnMobile: true,
      render: (donation) =>
        donation.photoCount > 0 ? (
          <button
            type="button"
            onClick={() => setViewingImages(donation)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[12px] font-medium text-winter-700 transition hover:bg-winter-50"
            aria-label={`View ${donation.photoCount} photo${donation.photoCount === 1 ? "" : "s"} for ${donation.id}`}
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {donation.photoCount}
          </button>
        ) : (
          <span className="text-[12px] text-ink-muted">—</span>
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
        eyebrow="Donor workspace"
        title={`Welcome back, ${demoDonor.name.split(" ")[0]}`}
        description="Register winter items, follow their collection, and see which shelter receives them. You only see your own donations."
        actions={
          <Link href="#centers" className="text-[12.5px] font-medium text-winter-700 hover:text-winter-600">
            Find a collection center
          </Link>
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="My donations" value={query.status === "loading" ? "—" : rows.length} icon={HeartHandshake} hint="Registered by you" accent="winter" isLoading={query.status === "loading"} />
        <DashboardCard label="Items given" value={query.status === "loading" ? "—" : formatNumber(totalItems(rows))} icon={Package} hint="Across all categories" accent="navy" isLoading={query.status === "loading"} />
        <DashboardCard label="Delivered" value={query.status === "loading" ? "—" : rows.filter((item) => item.status === "delivered").length} icon={CheckCircle2} hint="Received by shelters" accent="success" isLoading={query.status === "loading"} />
        <DashboardCard label="In progress" value={query.status === "loading" ? "—" : rows.filter((item) => item.status === "pending" || item.status === "collected" || item.status === "in_transit").length} icon={Truck} hint="Moving through the network" accent="accent" isLoading={query.status === "loading"} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <SectionCard
          title="Register a donation"
          description="Tell us what you are giving and where you will drop it off."
        >
          <DonationForm centers={centers} onSubmit={handleCreate} />
        </SectionCard>

        <div className="space-y-6">
          <SectionCard title="Track a donation" description="Live status of your most recent active donation.">
            {query.status === "loading" ? (
              <div className="space-y-3">
                <div className="h-5 w-32 animate-pulse rounded bg-navy-100" />
                <div className="h-16 animate-pulse rounded-lg bg-navy-100/70" />
              </div>
            ) : !activeDonation ? (
              <EmptyState
                title="Nothing to track yet"
                description="Register your first donation and its journey appears here."
                icon={Package}
                compact
              />
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-navy">
                      {activeDonation.quantity}{" "}
                      {pluralize(activeDonation.quantity, categoryMeta[activeDonation.category].label).toLowerCase()}
                    </p>
                    <p className="text-[11.5px] text-ink-soft">
                      {activeDonation.id} · {activeDonation.collectionCenter}
                    </p>
                  </div>
                  <StatusBadge tone={donationStatusMeta[activeDonation.status].tone}>
                    {donationStatusMeta[activeDonation.status].label}
                  </StatusBadge>
                </div>

                {activeDonation.status === "cancelled" ? (
                  <p className="mt-3 rounded-lg border border-danger-100 bg-danger-50 px-3 py-2 text-[12px] text-danger-700">
                    This donation was cancelled. Please contact the collection center.
                  </p>
                ) : (
                  <ol className="mt-5 grid grid-cols-4 gap-1">
                    {journey.map((step, index) => {
                      const currentIndex = statusIndex[activeDonation.status];
                      const done = index < currentIndex;
                      const active = index === currentIndex;
                      return (
                        <li key={step.status} className="relative">
                          {index > 0 ? (
                            <span
                              className={cn(
                                "absolute -left-1/2 top-3.5 h-0.5 w-full",
                                done || active ? "bg-winter-400" : "bg-navy-100",
                              )}
                              aria-hidden="true"
                            />
                          ) : null}
                          <div className="relative flex flex-col items-center text-center">
                            <span
                              className={cn(
                                "grid h-7 w-7 place-items-center rounded-full border-2 bg-white",
                                done && "border-winter-500 bg-winter-500 text-white",
                                active && "border-accent-400 text-accent-500",
                                !done && !active && "border-navy-200 text-navy-300",
                              )}
                            >
                              <step.icon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <span
                              className={cn(
                                "mt-1.5 text-[10.5px] font-medium leading-tight",
                                active ? "text-navy" : done ? "text-winter-700" : "text-ink-soft",
                              )}
                            >
                              {step.label}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                <div className="mt-5 rounded-lg border border-navy-100 bg-navy-50/50 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
                    Where it goes
                  </p>
                  <p className="mt-1 text-[12.5px] font-medium text-navy">
                    {activeDonation.shelterName ?? "A shelter is being matched by coordinators."}
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-ink-muted">
                    Drop-off: {activeDonation.collectionCenter}. Bring items clean and bagged.
                  </p>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard
            id="centers"
            title="Your collection centers"
            description="Drop-off locations closest to your registered address."
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-navy-100">
              {centers.map((center) => (
                <li key={center.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-medium text-navy">{center.name}</p>
                      <p className="mt-0.5 flex items-start gap-1 text-[11.5px] text-ink-muted">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-ink-soft" aria-hidden="true" />
                        {center.address}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-winter-50 px-2 py-0.5 text-[10.5px] font-medium text-winter-700">
                      {center.distanceKm} km
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    {center.hours} · {center.contact}
                  </p>
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      </div>

      <SectionCard
        id="history"
        title="Donation history"
        description="Your records only. Other donors are not visible in this view."
        bodyClassName="p-0"
        action={<span className="text-[11.5px] text-ink-soft">{rows.length} donations</span>}
      >
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(donation) => donation.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="My donation history"
          emptyTitle="No donations yet"
          emptyDescription="Register your first donation with the form above."
        />
      </SectionCard>

      {viewingImages ? (
        <DonationImagesDialog
          donationId={viewingImages.id}
          onClose={() => setViewingImages(null)}
        />
      ) : null}
    </>
  );
}
