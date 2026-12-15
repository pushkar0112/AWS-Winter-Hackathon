"use client";

import { useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMockQuery } from "@/hooks/useMockQuery";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/notifications";
import { formatNumber } from "@/lib/format";

export default function VolunteerNotificationsPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const query = useMockQuery(async () => {
    const [notifications, unread] = await Promise.all([
      listNotifications(false, 50),
      getUnreadCount(),
    ]);
    return { notifications, unread };
  });

  const data = query.data;
  const isLoading = query.status === "loading" || !data;

  return (
    <>
      <PageHeader
        eyebrow="Notifications"
        title="Notification center"
        description="Unread alerts, activity and updates for your account."
        actions={
          <button
            type="button"
            onClick={async () => {
              await markAllNotificationsRead();
              setRefreshKey((value) => value + 1);
              query.reload();
            }}
            className="rounded-md border border-navy-100 bg-white px-3 py-1.5 text-[12px] font-medium text-navy hover:bg-navy-50"
          >
            <CheckCheck className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            Mark all read
          </button>
        }
      />

      {query.status === "error" ? (
        <div className="mb-4 rounded-xl border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700">
          {query.error}
        </div>
      ) : null}

      <SectionCard title="Unread count" description="Current unread notifications.">
        {isLoading ? (
          <LoadingState label="Loading notifications" />
        ) : (
          <p className="text-2xl font-semibold text-navy">{formatNumber(data!.unread)}</p>
        )}
      </SectionCard>

      <SectionCard title="Notifications" description="Recent notification history.">
        {isLoading ? (
          <LoadingState label="Loading notifications" />
        ) : data!.notifications.items.length === 0 ? (
          <EmptyState title="No notifications" description="New events will appear here." compact />
        ) : (
          <ul className="divide-y divide-navy-100">
            {data!.notifications.items.map((item) => (
              <li key={item.notificationId} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-navy">{item.title}</p>
                  <p className="text-[11.5px] text-ink-muted">{item.message}</p>
                  <p className="mt-1 text-[10.5px] text-ink-soft">
                    {item.category} · {item.createdAt}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {!item.read ? (
                    <span className="rounded-full bg-winter-50 px-2 py-0.5 text-[10px] font-medium text-winter-700">
                      Unread
                    </span>
                  ) : (
                    <span className="rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-medium text-ink-soft">
                      Read
                    </span>
                  )}
                  {!item.read ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await markNotificationRead(item.notificationId);
                        query.reload();
                      }}
                      className="text-[11px] font-medium text-winter-700 hover:text-winter-600"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}