import { clone, mockRequest } from "@/services/api";
import { apiRequest, isLiveApi } from "@/services/apiClient";
import {
  donationTrend,
  donationVolumes,
  regions,
  shelters,
} from "@/data/demo";
import type {
  AnalyticsReport,
  Donation,
  DonationTrendPoint,
  Shelter,
  VolumePoint,
} from "@/types";

export async function getDonationTrend(): Promise<DonationTrendPoint[]> {
  return mockRequest(clone(donationTrend));
}

export async function getDonationVolumes(): Promise<VolumePoint[]> {
  return mockRequest(clone(donationVolumes));
}

export async function getRegionalPerformance() {
  return mockRequest(clone(regions));
}

export async function getCriticalShelters(): Promise<Shelter[]> {
  return mockRequest(
    clone(
      shelters
        .filter((shelter) => shelter.priority === "critical" || shelter.priority === "high")
        .sort((a, b) => b.occupants / b.capacity - a.occupants / a.capacity),
    ),
  );
}

export function sumDelivered(donations: Donation[]): number {
  return donations
    .filter((donation) => donation.status === "delivered")
    .reduce((total, donation) => total + donation.quantity, 0);
}

export async function getAnalytics(
  preset: string = "30d",
  start?: string,
  end?: string,
): Promise<AnalyticsReport> {
  if (isLiveApi()) {
    const params = new URLSearchParams();
    params.set("range", preset);
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    return apiRequest<AnalyticsReport>(`/analytics?${params.toString()}`);
  }
  // Mock fallback: minimal report from demo data.
  const totalDonations = donationVolumes.reduce((sum, point) => sum + point.received, 0);
  const report: AnalyticsReport = {
    role: "admin",
    generatedAt: new Date().toISOString(),
    range: { preset, start: start || "", end: end || "" },
    metrics: {
      totalDonations: donationVolumes.length,
      totalDonatedQuantity: totalDonations,
      totalDistributedQuantity: donationVolumes.reduce((sum, point) => sum + point.delivered, 0),
      availableInventory: 0,
      reservedInventory: 0,
      totalRequests: 0,
      pendingRequests: 0,
      approvedRequests: 0,
      rejectedRequests: 0,
      fulfilledRequests: 0,
      uniqueSheltersSupported: shelters.length,
      completedDeliveries: 0,
      deliverySuccessRate: 0,
      averageDonationToDeliveryDays: 0,
      verifiedBeneficiariesReached: shelters.reduce((sum, shelter) => sum + shelter.occupants, 0),
    },
    donationsOverTime: [],
    donationsByCategory: [],
    requestStatusCounts: {},
    inventoryBreakdown: [],
    shelterRankings: [],
    deliveryPerformance: {
      total: 0,
      delivered: 0,
      delayed: 0,
      scheduled: 0,
      inTransit: 0,
      successRate: 0,
      averageCompletionDays: 0,
    },
    urgencyDistribution: [],
    geographic: [],
    geographicAvailable: false,
  };
  return mockRequest(clone(report));
}

export const channelSplit = [
  { label: "Individual donors", value: 52 },
  { label: "Corporate drives", value: 27 },
  { label: "Community groups", value: 21 },
];
