import { clone, mockRequest } from "@/services/api";
import { recommendations as seedRecommendations } from "@/data/demo";
import type { Recommendation, RecommendationStatus } from "@/types";

/**
 * Simulated allocation output. No model is called in this phase.
 * Amazon Bedrock will produce this payload from inventory and shelter requests.
 */
let store: Recommendation[] = clone(seedRecommendations);

export async function listRecommendations(): Promise<Recommendation[]> {
  return mockRequest(clone(store));
}

export async function decideRecommendation(
  id: string,
  decision: RecommendationStatus,
): Promise<Recommendation> {
  const target = store.find((item) => item.id === id);
  if (!target) {
    throw new Error("Recommendation not found.");
  }
  target.status = decision;
  return mockRequest(clone(target));
}

export function averageMatchScore(items: Recommendation[]): number {
  if (items.length === 0) return 0;
  const total = items.reduce((sum, item) => sum + item.matchScore, 0);
  return Math.round(total / items.length);
}
