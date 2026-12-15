import { clone, mockRequest } from "@/services/api";
import { apiRequest, isLiveApi } from "@/services/apiClient";


export type Notification = {
  notificationId: string;
  recipientId: string;
  category: string;
  title: string;
  message: string;
  severity: string;
  read: boolean;
  createdAt: string;
  relatedType: string | null;
  relatedId: string | null;
  critical: boolean;
};

export type Activity = {
  activityId: string;
  createdAt: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  donorId: string | null;
  shelterId: string | null;
  volunteerId: string | null;
  fromStatus: string | null;
  toStatus: string | null;
};

export async function listNotifications(unreadOnly = false, limit = 50): Promise<{ items: Notification[]; unreadCount: number }> {
  if (isLiveApi()) {
    const query = `?limit=${limit}${unreadOnly ? "&unreadOnly=true" : ""}`;
    return apiRequest(`/notifications${query}`);
  }
  return mockRequest({ items: [], unreadCount: 0 });
}

export async function getUnreadCount(): Promise<number> {
  if (isLiveApi()) {
    const result = await apiRequest<{ unreadCount: number }>("/notifications/unread-count");
    return result.unreadCount;
  }
  return mockRequest(0);
}

export async function markNotificationRead(id: string): Promise<void> {
  if (isLiveApi()) {
    await apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
    return;
  }
  await mockRequest(null);
}

export async function markAllNotificationsRead(): Promise<number> {
  if (isLiveApi()) {
    const result = await apiRequest<{ updated: number }>("/notifications/read-all", { method: "POST" });
    return result.updated;
  }
  return mockRequest(0);
}

export async function getPreferences(): Promise<{ categories: string[] }> {
  if (isLiveApi()) return apiRequest("/notifications/preferences");
  return mockRequest({ categories: [] });
}

export async function updatePreferences(categories: string[]): Promise<{ categories: string[] }> {
  if (isLiveApi()) {
    return apiRequest("/notifications/preferences", { method: "PUT", body: { categories } });
  }
  return mockRequest({ categories });
}

export async function listActivity(limit = 50): Promise<Activity[]> {
  if (isLiveApi()) {
    const result = await apiRequest<{ items: Activity[] }>(`/activity?limit=${limit}`);
    return result.items;
  }
  return mockRequest([]);
}
