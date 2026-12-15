import { clone, mockRequest } from "@/services/api";
import { apiRequest, isLiveApi } from "@/services/apiClient";
import { recommendations as seedRecommendations } from "@/data/demo";
import type { Recommendation, RecommendationStatus } from "@/types";

let store: Recommendation[] = clone(seedRecommendations);

export async function listRecommendations(status?: RecommendationStatus): Promise<Recommendation[]> {
  if (isLiveApi()) {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiRequest<Recommendation[]>(`/allocations${query}`);
  }
  if (status) {
    return mockRequest(clone(store.filter((item) => item.status === status)));
  }
  return mockRequest(clone(store));
}

export async function generateRecommendations(): Promise<Recommendation[]> {
  if (isLiveApi()) {
    const result = await apiRequest<{ recommendations: Recommendation[] }>(
      "/allocations/generate",
      { method: "POST" },
    );
    return result.recommendations;
  }
  return mockRequest(clone(store));
}

export async function decideRecommendation(
  id: string,
  decision: RecommendationStatus,
  quantity?: number,
  reason?: string,
): Promise<Recommendation> {
  if (isLiveApi()) {
    if (decision === "approved") {
      return apiRequest<Recommendation>(`/allocations/${encodeURIComponent(id)}/approve`, {
        method: "POST",
        body: quantity ? { quantity } : {},
      });
    }
    return apiRequest<Recommendation>(`/allocations/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      body: { reason: reason || "Rejected by coordinator." },
    });
  }

  const target = store.find((item) => item.id === id);
  if (!target) {
    throw new Error("Recommendation not found.");
  }
  target.status = decision;
  if (decision === "approved" && quantity) {
    target.quantity = quantity;
    target.recommendedQuantity = quantity;
  }
  return mockRequest(clone(target));
}

export function averageMatchScore(items: Recommendation[]): number {
  if (items.length === 0) return 0;
  const total = items.reduce(
    (sum, item) => sum + (item.priorityScore ?? item.matchScore ?? 0),
    0,
  );
  return Math.round(total / items.length);
}
