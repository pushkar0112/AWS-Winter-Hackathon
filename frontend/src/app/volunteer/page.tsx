"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, MapPin, Route, Truck, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DeliveryCard } from "@/components/dashboard/DeliveryCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useMockQuery } from "@/hooks/useMockQuery";
import {
  activeVolunteerId,
  claimTask,
  listTasksForVolunteer,
  markTaskDelivered,
  markTaskPickedUp,
} from "@/services/volunteers";
import { demoVolunteer } from "@/data/demo";
import { formatNumber } from "@/lib/format";
import type { VolunteerTask } from "@/types";

export default function VolunteerDashboardPage() {
  const query = useMockQuery(() => listTasksForVolunteer(activeVolunteerId));
  const [tasks, setTasks] = useState<VolunteerTask[] | null>(null);
  const [pendingAction, setPendingAction] = useState<
    { type: "claim" | "pickup" | "deliver"; task: VolunteerTask } | null
  >(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const allTasks = tasks ?? query.data ?? [];
  const available = allTasks.filter((task) => task.status === "available");
  const mine = allTasks.filter(
    (task) => task.claimedBy === activeVolunteerId && task.status !== "delivered",
  );
  const openRouteKm = mine.reduce((sum, task) => sum + task.distanceKm, 0);

  const pickupCenters = Array.from(new Set(available.map((task) => task.pickupCenter)));
  const destinations = Array.from(new Set(available.map((task) => task.shelterName)));

  const applyUpdate = (updated: VolunteerTask) => {
    setTasks((current) =>
      (current ?? query.data ?? []).map((task) => (task.id === updated.id ? updated : task)),
    );
  };

  const runAction = async () => {
    if (!pendingAction) return;
    const { type, task } = pendingAction;
    setBusyTaskId(task.id);
    setMessage(null);
    try {
      if (type === "claim") {
        const updated = await claimTask(task.id, activeVolunteerId);
        applyUpdate(updated);
        setMessage(`Route ${task.id} claimed. Pick up at ${task.pickupCenter} during your window.`);
      } else if (type === "pickup") {
        const updated = await markTaskPickedUp(task.id);
        applyUpdate(updated);
        setMessage(`Route ${task.id} marked as picked up. Head to ${task.shelterName}.`);
      } else {
        const updated = await markTaskDelivered(task.id);
        applyUpdate(updated);
        setMessage(`Route ${task.id} delivered. The shelter will confirm the handover.`);
      }
      setPendingAction(null);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not update this task.");
      setPendingAction(null);
    } finally {
      setBusyTaskId(null);
    }
  };

  const isLoading = query.status === "loading" && tasks === null;

  return (
    <>
      <PageHeader
        eyebrow="Volunteer workspace"
        title={`Hi, ${demoVolunteer.name.split(" ")[0]}`}
        description="Claim a route near you, see pickup and destination details, and update the status as you go."
        actions={
          <Link href="#claimed" className="text-[12.5px] font-medium text-winter-700 hover:text-winter-600">
            My claimed tasks
          </Link>
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard label="Available tasks" value={isLoading ? "—" : available.length} icon={Route} hint="Open routes in your area" accent="winter" isLoading={isLoading} />
        <DashboardCard label="My claimed tasks" value={isLoading ? "—" : mine.length} icon={Truck} hint="Assigned to you" accent="accent" isLoading={isLoading} />
        <DashboardCard label="Route distance" value={isLoading ? "—" : `${openRouteKm.toFixed(1)} km`} icon={MapPin} hint="Total on claimed routes" accent="navy" isLoading={isLoading} />
        <DashboardCard label="Deliveries completed" value={34} icon={CheckCircle2} hint="Since joining in 2025" accent="success" isLoading={isLoading} />
      </section>

      {message ? (
        <p
          className="flex items-start gap-2 rounded-xl border border-success-100 bg-success-50 px-4 py-3 text-[12.5px] text-success-700"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <SectionCard
          title="Available delivery tasks"
          description="Open routes. First claim wins; the task then moves to your list."
          action={<span className="text-[11.5px] text-ink-soft">{available.length} open</span>}
        >
          {isLoading ? (
            <LoadingState variant="cards" rows={2} label="Loading available tasks" />
          ) : query.status === "error" ? (
            <EmptyState
              title="Tasks did not load"
              description={query.error ?? "Try again in a moment."}
              action={
                <button
                  type="button"
                  onClick={query.reload}
                  className="rounded-lg border border-navy-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-navy"
                >
                  Try again
                </button>
              }
            />
          ) : available.length === 0 ? (
            <EmptyState
              title="You are all caught up"
              description="No open routes right now. New tasks appear when shelters request items."
              icon={Route}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {available.map((task) => (
                <DeliveryCard
                  key={task.id}
                  task={task}
                  actionLabel="Claim task"
                  onAction={() => setPendingAction({ type: "claim", task })}
                  isActionLoading={busyTaskId === task.id}
                  actionDisabled={busyTaskId !== null}
                />
              ))}
            </div>
          )}
        </SectionCard>

        <div className="space-y-6">
          <SectionCard
            id="claimed"
            title="My claimed tasks"
            description="Routes assigned to you. Update the status at each handover."
            bodyClassName="p-4"
          >
            {isLoading ? (
              <LoadingState variant="list" rows={2} label="Loading your tasks" />
            ) : mine.length === 0 ? (
              <EmptyState title="No claimed tasks" description="Claim a route to see it here." icon={Truck} compact />
            ) : (
              <ul className="space-y-3">
                {mine.map((task) => (
                  <li key={task.id} className="rounded-lg border border-navy-100 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12.5px] font-medium text-navy">{task.title}</p>
                      <span className="shrink-0 rounded bg-navy-50 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-muted">
                        {task.id}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-ink-soft">
                      {task.pickupCenter} → {task.shelterName}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-muted">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {task.window}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAction({
                          type: task.status === "claimed" ? "pickup" : "deliver",
                          task,
                        })
                      }
                      disabled={busyTaskId !== null}
                      className="mt-2.5 w-full rounded-md border border-navy-200 bg-white px-3 py-1.5 text-[11.5px] font-medium text-navy transition hover:border-winter-400 hover:bg-winter-50/60 disabled:opacity-60"
                    >
                      {task.status === "claimed" ? "Mark picked up" : "Mark delivered"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            id="pickups"
            title="Pickup and destination points"
            description="Locations on today's open routes."
            bodyClassName="p-0"
          >
            <div className="px-5 py-4">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
                <Warehouse className="h-3.5 w-3.5" aria-hidden="true" />
                Pickup centers
              </p>
              <ul className="mt-2 space-y-1.5">
                {pickupCenters.length === 0 ? (
                  <li className="text-[12px] text-ink-soft">No open pickups.</li>
                ) : (
                  pickupCenters.map((center) => (
                    <li key={center} className="flex items-center justify-between text-[12px]">
                      <span className="text-ink-muted">{center}</span>
                      <span className="text-[10.5px] text-ink-soft">
                        {available.filter((task) => task.pickupCenter === center).length} tasks
                      </span>
                    </li>
                  ))
                )}
              </ul>

              <p className="mt-4 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Destination shelters
              </p>
              <ul className="mt-2 space-y-1.5">
                {destinations.map((shelter) => (
                  <li key={shelter} className="flex items-center justify-between text-[12px]">
                    <span className="text-ink-muted">{shelter}</span>
                    <span className="text-[10.5px] text-ink-soft">
                      {formatNumber(available.filter((task) => task.shelterName === shelter).reduce((sum, task) => sum + task.quantity, 0))} items
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </SectionCard>
        </div>
      </div>

      <ConfirmationDialog
        open={pendingAction !== null}
        title={
          pendingAction?.type === "claim"
            ? "Claim this delivery route?"
            : pendingAction?.type === "pickup"
              ? "Confirm pickup"
              : "Confirm delivery"
        }
        description={
          pendingAction
            ? pendingAction.type === "claim"
              ? `${pendingAction.task.quantity} items from ${pendingAction.task.pickupCenter} to ${pendingAction.task.shelterName}. Window: ${pendingAction.task.window}.`
              : pendingAction.type === "pickup"
                ? `Mark ${pendingAction.task.id} as picked up. The shelter will see the route as in transit.`
                : `Confirm that ${pendingAction.task.shelterName} received the items for ${pendingAction.task.id}. The shelter still signs off separately.`
            : ""
        }
        confirmLabel={
          pendingAction?.type === "claim"
            ? "Claim route"
            : pendingAction?.type === "pickup"
              ? "Yes, picked up"
              : "Yes, delivered"
        }
        isConfirming={busyTaskId !== null}
        onConfirm={runAction}
        onClose={() => setPendingAction(null)}
      />
    </>
  );
}
