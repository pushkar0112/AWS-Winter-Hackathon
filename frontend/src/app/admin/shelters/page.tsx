"use client";

import Link from "next/link";
import { ArrowRight, Building2, MapPin, Phone, UserRound } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/dashboard/ProgressBar";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMockQuery } from "@/hooks/useMockQuery";
import { listShelters } from "@/services/shelters";
import { urgencyMeta } from "@/lib/status";
import { buttonStyles } from "@/components/ui/PrimaryButton";

export default function AdminSheltersPage() {
  const query = useMockQuery(listShelters);
  const shelters = query.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Network"
        title="Partner shelters"
        description="Occupancy, supply coverage and the coordinator contact for every shelter in the network."
      />

      {query.status === "loading" ? (
        <LoadingState variant="cards" rows={6} label="Loading shelters" />
      ) : query.status === "error" ? (
        <EmptyState
          title="Shelters did not load"
          description={query.error ?? "Try again."}
          icon={Building2}
          action={
            <button type="button" onClick={query.reload} className={buttonStyles("secondary", "sm")}>
              Try again
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shelters.map((shelter) => {
            const occupancy = Math.round((shelter.occupants / shelter.capacity) * 100);
            const priority = urgencyMeta[shelter.priority];
            return (
              <article key={shelter.id} className="card-surface flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold text-navy">{shelter.name}</h2>
                    <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-ink-soft">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {shelter.city}
                    </p>
                  </div>
                  <StatusBadge tone={priority.tone}>{priority.label}</StatusBadge>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-ink-muted">Occupancy</span>
                    <span className="font-medium text-navy">
                      {shelter.occupants} / {shelter.capacity} beds
                    </span>
                  </div>
                  <ProgressBar
                    value={shelter.occupants}
                    max={shelter.capacity}
                    tone={occupancy > 95 ? "danger" : occupancy > 85 ? "accent" : "winter"}
                    label={`${shelter.name} occupancy`}
                    className="mt-2"
                  />
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    {occupancy}% full · {shelter.itemsOnHand} winter items on hand
                  </p>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-navy-100 bg-navy-50/50 p-3 text-[11.5px]">
                  <div>
                    <dt className="text-ink-soft">Open requests</dt>
                    <dd className="mt-0.5 font-semibold text-navy">{shelter.openRequests}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-soft">Address</dt>
                    <dd className="mt-0.5 truncate text-navy" title={shelter.address}>
                      {shelter.address.split(",")[0]}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 space-y-1.5 text-[11.5px] text-ink-muted">
                  <p className="flex items-center gap-1.5">
                    <UserRound className="h-3 w-3 text-ink-soft" aria-hidden="true" />
                    {shelter.contactName}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3 w-3 text-ink-soft" aria-hidden="true" />
                    {shelter.contactPhone}
                  </p>
                </div>

                <Link
                  href="/admin/requests"
                  className="mt-4 inline-flex items-center gap-1.5 border-t border-navy-100 pt-3.5 text-[12px] font-medium text-winter-700 hover:text-winter-600"
                >
                  View requests
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
