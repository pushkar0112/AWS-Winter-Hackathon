import { clone, mockRequest } from "@/services/api";
import {
  donationTrend,
  donationVolumes,
  regions,
  shelters,
} from "@/data/demo";
import type { Donation, DonationTrendPoint, Shelter, VolumePoint } from "@/types";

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

export const channelSplit = [
  { label: "Individual donors", value: 52 },
  { label: "Corporate drives", value: 27 },
  { label: "Community groups", value: 21 },
];
