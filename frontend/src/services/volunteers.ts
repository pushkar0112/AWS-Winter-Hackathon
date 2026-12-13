import { clone, mockRequest } from "@/services/api";
import { apiRequest, isLiveApi } from "@/services/apiClient";
import {
  deliveries as seedDeliveries,
  demoVolunteer,
  volunteerTasks as seedTasks,
  volunteers as seedVolunteers,
} from "@/data/demo";
import type { Delivery, Volunteer, VolunteerTask } from "@/types";

let tasks: VolunteerTask[] = clone(seedTasks);
const deliveries = clone(seedDeliveries);
const volunteers = clone(seedVolunteers);

export async function listTasks(): Promise<VolunteerTask[]> {
  if (isLiveApi()) return apiRequest<VolunteerTask[]>("/tasks");
  return mockRequest(clone(tasks));
}

/** Volunteers only see tasks that are open or assigned to them. */
export async function listTasksForVolunteer(volunteerId: string): Promise<VolunteerTask[]> {
  // The API filters the list for the signed-in volunteer.
  if (isLiveApi()) return apiRequest<VolunteerTask[]>("/tasks");
  return mockRequest(
    clone(
      tasks.filter(
        (task) => task.status === "available" || task.claimedBy === volunteerId,
      ),
    ),
  );
}

export async function claimTask(taskId: string, volunteerId: string): Promise<VolunteerTask> {
  if (isLiveApi()) {
    return apiRequest<VolunteerTask>(
      `/tasks/${encodeURIComponent(taskId)}/claim`,
      { method: "POST" },
    );
  }

  const task = tasks.find((item) => item.id === taskId);
  if (!task) {
    throw new Error("Task not found.");
  }
  if (task.status !== "available") {
    throw new Error("Another volunteer already claimed this task.");
  }

  const updated: VolunteerTask = {
    ...task,
    status: "claimed",
    claimedBy: volunteerId,
  };
  tasks = tasks.map((item) => (item.id === taskId ? updated : item));
  return mockRequest(clone(updated));
}

export async function markTaskPickedUp(taskId: string): Promise<VolunteerTask> {
  if (isLiveApi()) {
    return apiRequest<VolunteerTask>(`/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      body: { status: "picked_up" },
    });
  }

  const task = tasks.find((item) => item.id === taskId);
  if (!task) throw new Error("Task not found.");
  const updated: VolunteerTask = { ...task, status: "picked_up" };
  tasks = tasks.map((item) => (item.id === taskId ? updated : item));
  return mockRequest(clone(updated));
}

export async function markTaskDelivered(taskId: string): Promise<VolunteerTask> {
  if (isLiveApi()) {
    return apiRequest<VolunteerTask>(`/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      body: { status: "delivered" },
    });
  }

  const task = tasks.find((item) => item.id === taskId);
  if (!task) throw new Error("Task not found.");
  const updated: VolunteerTask = { ...task, status: "delivered" };
  tasks = tasks.map((item) => (item.id === taskId ? updated : item));
  return mockRequest(clone(updated));
}

export async function listDeliveries(): Promise<Delivery[]> {
  if (isLiveApi()) return apiRequest<Delivery[]>("/deliveries");
  return mockRequest(clone(deliveries));
}

export async function listVolunteers(): Promise<Volunteer[]> {
  if (isLiveApi()) return apiRequest<Volunteer[]>("/volunteers");
  return mockRequest(clone(volunteers));
}

export const activeVolunteerId = demoVolunteer.id;
