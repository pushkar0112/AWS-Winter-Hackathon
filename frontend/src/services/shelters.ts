import { clone, mockRequest } from "@/services/api";
import { apiRequest, isLiveApi } from "@/services/apiClient";
import {
  demoShelter,
  inventory as seedInventory,
  shelterRequests as seedRequests,
  shelters as seedShelters,
} from "@/data/demo";
import type {
  InventoryRow,
  ItemCategory,
  NewRequestInput,
  Shelter,
  ShelterRequest,
} from "@/types";

let requests: ShelterRequest[] = clone(seedRequests);
const shelters = clone(seedShelters);
let inventory: InventoryRow[] = clone(seedInventory);

export async function listShelters(): Promise<Shelter[]> {
  if (isLiveApi()) return apiRequest<Shelter[]>("/shelters");
  return mockRequest(clone(shelters));
}

export async function getShelter(id: string = demoShelter.id): Promise<Shelter> {
  if (isLiveApi()) {
    return apiRequest<Shelter>("/shelters/me");
  }

  const shelter = shelters.find((item) => item.id === id);
  if (!shelter) {
    throw new Error("Shelter not found.");
  }
  return mockRequest(clone(shelter));
}

/** Shelters only ever see their own requests. */
export async function listRequestsByShelter(shelterId: string): Promise<ShelterRequest[]> {
  // The API scopes requests to the signed-in shelter.
  if (isLiveApi()) return apiRequest<ShelterRequest[]>("/requests");
  return mockRequest(clone(requests.filter((request) => request.shelterId === shelterId)));
}

export async function listRequests(): Promise<ShelterRequest[]> {
  if (isLiveApi()) return apiRequest<ShelterRequest[]>("/requests");
  return mockRequest(clone(requests));
}

export async function createRequest(
  shelterId: string,
  input: NewRequestInput,
): Promise<ShelterRequest> {
  if (isLiveApi()) {
    return apiRequest<ShelterRequest>("/requests", {
      method: "POST",
      body: {
        category: input.category,
        quantity: input.quantity,
        urgency: input.urgency,
        neededBy: input.neededBy,
        notes: input.notes,
      },
    });
  }

  const shelter = shelters.find((item) => item.id === shelterId);
  if (!shelter) {
    throw new Error("Shelter not found.");
  }

  const request: ShelterRequest = {
    id: `REQ-${513 + requests.length}`,
    shelterId,
    shelterName: shelter.name,
    category: input.category,
    quantity: input.quantity,
    urgency: input.urgency,
    status: "pending",
    createdAt: "2026-12-13",
    neededBy: input.neededBy,
  };

  requests = [request, ...requests];
  return mockRequest(request);
}

export async function approveRequest(requestId: string): Promise<ShelterRequest> {
  if (isLiveApi()) {
    const decision = await apiRequest<{ request: ShelterRequest }>(
      `/requests/${encodeURIComponent(requestId)}/approve`,
      { method: "POST" },
    );
    return decision.request;
  }

  const target = requests.find((request) => request.id === requestId);
  if (!target) {
    throw new Error("Request not found.");
  }
  target.status = "approved";
  return mockRequest(clone(target));
}

export async function confirmAllocation(requestId: string): Promise<ShelterRequest> {
  if (isLiveApi()) {
    return apiRequest<ShelterRequest>(
      `/requests/${encodeURIComponent(requestId)}/receive`,
      { method: "POST" },
    );
  }

  const target = requests.find((request) => request.id === requestId);
  if (!target) {
    throw new Error("Allocation not found.");
  }
  target.status = "fulfilled";
  return mockRequest(clone(target));
}

export async function listInventory(): Promise<InventoryRow[]> {
  if (isLiveApi()) return apiRequest<InventoryRow[]>("/inventory");
  return mockRequest(clone(inventory));
}

export function inventoryTotals(rows: InventoryRow[], category?: ItemCategory) {
  return rows
    .filter((row) => (category ? row.category === category : true))
    .reduce(
      (totals, row) => ({
        available: totals.available + row.available,
        reserved: totals.reserved + row.reserved,
        distributed: totals.distributed + row.distributed,
      }),
      { available: 0, reserved: 0, distributed: 0 },
    );
}

export async function listAllocations(): Promise<ShelterRequest[]> {
  // Approved requests are shown as active allocations for the shelter view.
  if (isLiveApi()) return apiRequest<ShelterRequest[]>("/requests?status=approved");
  inventory = [...inventory];
  return mockRequest(clone(requests.filter((request) => request.status === "approved")));
}
