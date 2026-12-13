"use client";

import { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DataTable, type DataTableColumn } from "@/components/dashboard/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useMockQuery } from "@/hooks/useMockQuery";
import { approveRequest, listRequests } from "@/services/shelters";
import { categoryMeta, requestStatusMeta, urgencyMeta } from "@/lib/status";
import { cn, formatDate, pluralize } from "@/lib/format";
import type { ShelterRequest } from "@/types";

const tabs = ["all", "pending", "approved", "fulfilled"] as const;
type Tab = (typeof tabs)[number];

const tabLabels: Record<Tab, string> = {
  all: "All requests",
  pending: "Pending review",
  approved: "Approved",
  fulfilled: "Fulfilled",
};

export default function AdminRequestsPage() {
  const query = useMockQuery(listRequests);
  const [tab, setTab] = useState<Tab>("all");
  const [requests, setRequests] = useState<ShelterRequest[] | null>(null);
  const [pendingApproval, setPendingApproval] = useState<ShelterRequest | null>(null);
  const [isApproving, setIsApproving] = useState(false);

  const rows = requests ?? query.data ?? [];
  const visible = useMemo(
    () => (tab === "all" ? rows : rows.filter((request) => request.status === tab)),
    [rows, tab],
  );

  const handleApprove = async () => {
    if (!pendingApproval) return;
    setIsApproving(true);
    try {
      const updated = await approveRequest(pendingApproval.id);
      setRequests(rows.map((request) => (request.id === updated.id ? updated : request)));
      setPendingApproval(null);
    } finally {
      setIsApproving(false);
    }
  };

  const columns: DataTableColumn<ShelterRequest>[] = [
    {
      key: "id",
      header: "Request",
      render: (request) => (
        <div>
          <p className="font-medium text-navy">{request.id}</p>
          <p className="text-[11.5px] text-ink-soft">Raised {formatDate(request.createdAt)}</p>
        </div>
      ),
    },
    { key: "shelter", header: "Shelter", render: (request) => <span className="text-navy">{request.shelterName}</span> },
    {
      key: "items",
      header: "Items needed",
      render: (request) => (
        <span>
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
    {
      key: "action",
      header: "",
      align: "right",
      render: (request) =>
        request.status === "pending" ? (
          <PrimaryButton size="sm" variant="secondary" onClick={() => setPendingApproval(request)}>
            Approve
          </PrimaryButton>
        ) : (
          <span className="text-[11.5px] text-ink-soft">{request.status === "approved" ? "Awaiting delivery" : "Closed"}</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Shelter requests"
        description="Requests from partner shelters, with urgency and deadlines. Approving a request reserves stock for allocation."
      />

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((option) => {
          const count = option === "all" ? rows.length : rows.filter((request) => request.status === option).length;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setTab(option)}
              aria-pressed={tab === option}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition",
                tab === option
                  ? "border-navy bg-navy text-white"
                  : "border-navy-200 bg-white text-ink-muted hover:border-navy-300 hover:text-navy",
              )}
            >
              {tabLabels[option]}
              <span
                className={cn(
                  "rounded-full px-1.5 text-[10.5px]",
                  tab === option ? "bg-white/20 text-white" : "bg-navy-50 text-ink-muted",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <SectionCard
        title={tabLabels[tab]}
        description="Requests sorted by date raised. Critical needs also appear on the overview."
        bodyClassName="p-0"
      >
        <DataTable
          columns={columns}
          rows={visible}
          getRowKey={(request) => request.id}
          isLoading={query.status === "loading"}
          error={query.error}
          caption="Shelter requests"
          emptyTitle="No requests in this view"
          emptyDescription="Shelters create requests from their own dashboard."
        />
      </SectionCard>

      <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-white p-4 text-[12px] leading-relaxed text-ink-muted">
        <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-winter-500" aria-hidden="true" />
        <p>
          Approval reserves stock but does not dispatch it. Dispatch happens from the AI allocation
          review or the deliveries page. All changes here are local demo state.
        </p>
      </div>

      <ConfirmationDialog
        open={pendingApproval !== null}
        title="Approve this shelter request?"
        description={
          pendingApproval
            ? `${pendingApproval.shelterName} requested ${pendingApproval.quantity} ${pluralize(pendingApproval.quantity, categoryMeta[pendingApproval.category].label).toLowerCase()} by ${formatDate(pendingApproval.neededBy)}. This reserves stock at the nearest hub for allocation.`
            : ""
        }
        confirmLabel="Approve request"
        isConfirming={isApproving}
        onConfirm={handleApprove}
        onClose={() => setPendingApproval(null)}
      />
    </>
  );
}
