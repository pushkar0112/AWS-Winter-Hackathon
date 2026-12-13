"use client";

import { useState } from "react";
import {
  BedDouble,
  CheckCircle2,
  ClipboardList,
  Home,
  Phone,
  PackageCheck,
  ShieldAlert,
  Truck,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { ProgressBar } from "@/components/dashboard/ProgressBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { RequestForm } from "@/components/forms/RequestForm";
import { useMockQuery } from "@/hooks/useMockQuery";
import {
  confirmAllocation,
  createRequest,
  getShelter,
  listRequestsByShelter,
} from "@/services/shelters";
import { listDeliveries } from "@/services/volunteers";
import { demoShelter } from "@/data/demo";
import { categoryMeta, deliveryStatusMeta, requestStatusMeta, urgencyMeta } from "@/lib/status";
import { formatDate, pluralize } from "@/lib/format";
import type { NewRequestInput, ShelterRequest } from "@/types";

export default function ShelterDashboardPage() {
  const query = useMockQuery(async () => {
    const [shelter, requests, deliveries] = await Promise.all([
      getShelter(demoShelter.id),
      listRequestsByShelter(demoShelter.id),
      listDeliveries(),
    ]);
    return {
      shelter,
      requests,
      deliveries: deliveries.filter((delivery) => delivery.shelterName === demoShelter.name),
    };
  });

  const [requests, setRequests] = useState<ShelterRequest[] | null>(null);
  const [confirming, setConfirming] = useState<ShelterRequest | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const shelter = query.data?.shelter;
  const rows = requests ?? query.data?.requests ?? [];
  const allocations = rows.filter((request) => request.status === "approved");
  const incoming = query.data?.deliveries ?? [];
  const openRequests = rows.filter((request) => request.status === "pending");

  const handleCreate = async (input: NewRequestInput) => {
    const created = await createRequest(demoShelter.id, input);
    setRequests((current) => [created, ...(current ?? query.data?.requests ?? [])]);
  };

  const handleConfirm = async () => {
    if (!confirming) return;
    setIsConfirming(true);
    try {
      const updated = await confirmAllocation(confirming.id);
      setRequests((current) =>
        (current ?? query.data?.requests ?? []).map((request) =>
          request.id === updated.id ? updated : request,
        ),
      );
      setMessage(`Receipt confirmed for ${confirming.quantity} ${pluralize(confirming.quantity, categoryMeta[confirming.category].label).toLowerCase()}.`);
      setConfirming(null);
    } finally {
      setIsConfirming(false);
    }
  };

  const columns: DataTableColumn<ShelterRequest>[] = [
    {
      key: "id",
      header: "Request",
      render: (request) => (
        <div>
          <p className="font-medium text-navy">{request.id}</p>
          <p className="text-[11.5px] text-ink-soft">{formatDate(request.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (request) => (
        <span className="text-navy">
          {request.quantity} {pluralize(request.quantity, categoryMeta[request.category].label).toLowerCase()}
        </span>
      ),
    },
    {
      key: "urgency",
      header: "Urgency",
      render: (request) => {
        const meta = urgencyMeta[request.urgency];
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
    {
      key: "neededBy",
      header: "Needed by",
      hideOnMobile: true,
      render: (request) => formatDate(request.neededBy),
    },
    {
      key: "status",
      header: "Status",
      render: (request) => {
        const meta = requestStatusMeta[request.status];
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Shelter workspace"
        title={shelter?.name ?? "Shelter overview"}
        description="Your shelter's beds, stock and requests. Other shelters are not visible in this view."
        actions={
          shelter ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-[11.5px] font-medium text-ink-muted">
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              {shelter.city}
            </span>
          ) : null
        }
      />

      {message ? (
        <p className="flex items-start gap-2 rounded-xl border border-success-100 bg-success-50 px-4 py-3 text-[12.5px] text-success-700" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard
          label="Residents tonight"
          value={query.status === "loading" || !shelter ? "—" : `${shelter.occupants}/${shelter.capacity}`}
          icon={BedDouble}
          hint={shelter ? `${Math.round((shelter.occupants / shelter.capacity) * 100)}% of beds in use` : undefined}
          accent="winter"
          isLoading={query.status === "loading"}
        />
        <DashboardCard
          label="Winter items on hand"
          value={query.status === "loading" || !shelter ? "—" : shelter.itemsOnHand}
          icon={PackageCheck}
          hint="Blankets, jackets and sweaters"
          accent="navy"
          isLoading={query.status === "loading"}
        />
        <DashboardCard
          label="Open requests"
          value={query.status === "loading" ? "—" : openRequests.length}
          icon={ClipboardList}
          hint="Awaiting coordinator review"
          accent="accent"
          isLoading={query.status === "loading"}
        />
        <DashboardCard
          label="Approved allocations"
          value={query.status === "loading" ? "—" : allocations.length}
          icon={Truck}
          hint="Expected deliveries"
          accent="success"
          isLoading={query.status === "loading"}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <SectionCard
            title="Shelter overview"
            description="Beds and supply coverage for tonight."
            bodyClassName="p-0"
          >
            {query.status === "loading" || !shelter ? (
              <div className="p-5">
                <LoadingState label="Loading shelter" />
              </div>
            ) : (
              <>
                <div className="px-5 py-4">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-ink-muted">Bed occupancy</span>
                    <span className="font-medium text-navy">
                      {shelter.occupants} of {shelter.capacity} beds
                    </span>
                  </div>
                  <ProgressBar
                    value={shelter.occupants}
                    max={shelter.capacity}
                    tone={shelter.occupants / shelter.capacity > 0.95 ? "danger" : "winter"}
                    label="Bed occupancy"
                    className="mt-2"
                  />
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    {shelter.capacity - shelter.occupants} beds free. Cold weather advisory is active tonight.
                  </p>

                  <div className="mt-4 flex items-center justify-between text-[12px]">
                    <span className="text-ink-muted">Winter items per resident</span>
                    <span className="font-medium text-navy">
                      {(shelter.itemsOnHand / shelter.occupants).toFixed(2)}
                    </span>
                  </div>
                  <ProgressBar
                    value={shelter.itemsOnHand}
                    max={shelter.occupants}
                    tone={shelter.itemsOnHand < shelter.occupants ? "accent" : "success"}
                    label="Winter item coverage"
                    className="mt-2"
                  />
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    Target is one winter item per resident. Current stock covers{" "}
                    {Math.round((shelter.itemsOnHand / shelter.occupants) * 100)}%.
                  </p>
                </div>

                <div className="border-t border-navy-100 bg-navy-50/50 px-5 py-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
                    Shelter contact
                  </p>
                  <div className="mt-1.5 space-y-1 text-[12px] text-ink-muted">
                    <p className="flex items-center gap-1.5">
                      <UserRound className="h-3 w-3 text-ink-soft" aria-hidden="true" />
                      {shelter.contactName}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3 text-ink-soft" aria-hidden="true" />
                      {shelter.contactPhone}
                    </p>
                    <p className="text-[11.5px] text-ink-soft">{shelter.address}</p>
                  </div>
                </div>
              </>
            )}
          </SectionCard>

          <SectionCard
            id="allocations"
            title="Allocations to confirm"
            description="Approved items on their way to you. Confirm receipt to close each request."
            bodyClassName="p-0"
          >
            {query.status === "loading" ? (
              <div className="p-5">
                <LoadingState variant="list" rows={2} label="Loading allocations" />
              </div>
            ) : allocations.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No allocations to confirm"
                  description="Approved requests appear here with a confirm button."
                  icon={PackageCheck}
                  compact
                />
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {allocations.map((request) => (
                  <li key={request.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-medium text-navy">
                          {request.quantity}{" "}
                          {pluralize(request.quantity, categoryMeta[request.category].label).toLowerCase()}
                        </p>
                        <p className="text-[11.5px] text-ink-soft">
                          {request.id} · needed by {formatDate(request.neededBy)}
                        </p>
                      </div>
                      <StatusBadge tone={urgencyMeta[request.urgency].tone}>
                        {urgencyMeta[request.urgency].label}
                      </StatusBadge>
                    </div>
                    <PrimaryButton
                      size="sm"
                      variant="secondary"
                      className="mt-2.5"
                      onClick={() => setConfirming(request)}
                    >
                      Confirm received
                    </PrimaryButton>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Incoming deliveries" description="Routes scheduled to this address." bodyClassName="p-0">
            {incoming.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No scheduled deliveries" description="Routes appear after a coordinator dispatches an allocation." icon={Truck} compact />
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {incoming.map((delivery) => {
                  const meta = deliveryStatusMeta[delivery.status];
                  return (
                    <li key={delivery.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div>
                        <p className="text-[12.5px] font-medium text-navy">
                          {delivery.items} · {delivery.volunteerName}
                        </p>
                        <p className="text-[11px] text-ink-soft">
                          {delivery.reference} · {formatDate(delivery.scheduledFor)}
                        </p>
                      </div>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard
            id="request"
            title="Request blankets or jackets"
            description="State the quantity, urgency and date you need it by."
          >
            <RequestForm shelterName={shelter?.name ?? demoShelter.name} onSubmit={handleCreate} />
          </SectionCard>

          {shelter && shelter.priority !== "low" ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-danger-100 bg-danger-50 p-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger-600" aria-hidden="true" />
              <p className="text-[12px] leading-relaxed text-danger-700">
                <span className="font-semibold">High demand alert.</span> This shelter is marked{" "}
                {shelter.priority} priority with {shelter.capacity - shelter.occupants} beds free.
                Requests need coordinator approval before dispatch.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <SectionCard
        title="My request history"
        description="Only this shelter's requests are shown."
        bodyClassName="p-0"
        action={<span className="text-[11.5px] text-ink-soft">{rows.length} requests</span>}
      >
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(request) => request.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="My shelter requests"
          emptyTitle="No requests yet"
          emptyDescription="Use the request form above to ask for winter items."
        />
      </SectionCard>

      <ConfirmationDialog
        open={confirming !== null}
        title="Confirm this delivery?"
        description={
          confirming
            ? `You are confirming that ${confirming.shelterName} received ${confirming.quantity} ${pluralize(confirming.quantity, categoryMeta[confirming.category].label).toLowerCase()}. The request closes and inventory is marked as distributed.`
            : ""
        }
        confirmLabel="Confirm received"
        isConfirming={isConfirming}
        onConfirm={handleConfirm}
        onClose={() => setConfirming(null)}
      />
    </>
  );
}
