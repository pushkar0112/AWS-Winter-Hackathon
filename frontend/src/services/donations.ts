import { clone, mockRequest } from "@/services/api";
import {
  apiRequest,
  isLiveApi,
  uploadFileToPresignedUrl,
} from "@/services/apiClient";
import { collectionCenters, donations as seedDonations } from "@/data/demo";
import type {
  CollectionCenter,
  Donation,
  DonationImages,
  NewDonationInput,
  DonationStatus,
  UploadUrls,
} from "@/types";

export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** In-memory demo store. Replace with DynamoDB access through API Gateway later. */
let store: Donation[] = clone(seedDonations);

export async function listDonations(): Promise<Donation[]> {
  if (isLiveApi()) return apiRequest<Donation[]>("/donations");
  return mockRequest(clone(store));
}

export async function listDonationsByDonor(donorId: string): Promise<Donation[]> {
  // The API scopes donations to the signed-in donor, so the id is not sent.
  if (isLiveApi()) return apiRequest<Donation[]>("/donations");
  return mockRequest(clone(store.filter((donation) => donation.donorId === donorId)));
}

export async function createDonation(
  input: NewDonationInput,
  donor: { id: string; name: string },
): Promise<Donation> {
  if (isLiveApi()) {
    return apiRequest<Donation>("/donations", { method: "POST", body: input });
  }

  const center = collectionCenters.find((item) => item.id === input.collectionCenterId);
  if (!center) {
    throw new Error("Choose a collection center before submitting.");
  }

  const nextNumber = 2862 + store.length;
  const donation: Donation = {
    id: `DON-${nextNumber}`,
    donorId: donor.id,
    donorName: donor.name,
    category: input.category,
    quantity: input.quantity,
    condition: input.condition,
    status: "pending",
    collectionCenter: center.name,
    shelterName: null,
    createdAt: "2026-12-13",
    photoCount: 0,
    photoKeys: [],
    notes: input.notes.trim(),
  };

  store = [donation, ...store];
  return mockRequest(donation);
}

export async function updateDonationStatus(
  id: string,
  status: DonationStatus,
): Promise<Donation> {
  if (isLiveApi()) {
    return apiRequest<Donation>(`/donations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { status },
    });
  }

  const target = store.find((donation) => donation.id === id);
  if (!target) {
    throw new Error("Donation not found.");
  }
  target.status = status;
  return mockRequest(clone(target));
}

export async function listCollectionCenters(): Promise<CollectionCenter[]> {
  if (isLiveApi()) return apiRequest<CollectionCenter[]>("/collection-centers");
  return mockRequest(clone(collectionCenters));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Upload photos for a donation that already exists.
 *
 * Live mode: ask the API for presigned PUT URLs, upload each file straight to
 * S3, then confirm the keys. Demo mode keeps local object URLs so the previews
 * still show in this session.
 */
export async function uploadDonationPhotos(
  donationId: string,
  files: File[],
  onProgress?: (fraction: number) => void,
): Promise<Donation> {
  if (files.length === 0) {
    if (isLiveApi()) {
      return apiRequest<Donation>(`/donations/${encodeURIComponent(donationId)}`);
    }
    const current = store.find((donation) => donation.id === donationId);
    if (!current) throw new Error("Donation not found.");
    return clone(current);
  }

  if (isLiveApi()) {
    const targets = await apiRequest<UploadUrls>("/donations/upload-url", {
      method: "POST",
      body: {
        donationId,
        files: files.map((file) => ({
          fileName: file.name,
          contentType: file.type,
          size: file.size,
        })),
      },
    });

    const completed = files.map(() => 0);
    const report = () => {
      const total = completed.reduce((sum, value) => sum + value, 0);
      onProgress?.(total / files.length);
    };

    for (let index = 0; index < targets.uploads.length; index += 1) {
      const target = targets.uploads[index];
      const file = files[index];
      if (!target || !file) continue;
      await uploadFileToPresignedUrl(target, file, (fraction) => {
        completed[index] = fraction;
        report();
      });
    }

    return apiRequest<Donation>(
      `/donations/${encodeURIComponent(donationId)}/confirm-upload`,
      {
        method: "POST",
        body: { keys: targets.uploads.map((target) => target.key) },
      },
    );
  }

  const current = store.find((donation) => donation.id === donationId);
  if (!current) {
    throw new Error("Donation not found.");
  }

  const keys = files.map((file) => URL.createObjectURL(file));
  const updated: Donation = {
    ...current,
    photoKeys: [...(current.photoKeys ?? []), ...keys],
    photoCount: (current.photoCount ?? 0) + keys.length,
  };
  store = store.map((donation) => (donation.id === donationId ? updated : donation));

  for (let step = 1; step <= 4; step += 1) {
    onProgress?.(step / 4);
    await delay(60);
  }
  return mockRequest(clone(updated));
}

/** Short-lived signed image URLs for the donor's own donation. */
export async function getDonationImages(donationId: string): Promise<DonationImages> {
  if (isLiveApi()) {
    return apiRequest<DonationImages>(
      `/donations/${encodeURIComponent(donationId)}/images`,
    );
  }

  const donation = store.find((item) => item.id === donationId);
  const keys = donation?.photoKeys ?? [];
  const images = keys
    .filter((key) => key.startsWith("blob:"))
    .map((key) => ({ key, url: key }));
  const missing = keys.filter((key) => !key.startsWith("blob:"));
  return mockRequest({ donationId, images, missing });
}

export function countByStatus(donations: Donation[], status: DonationStatus): number {
  return donations.filter((donation) => donation.status === status).length;
}

export function totalItems(donations: Donation[]): number {
  return donations.reduce((total, donation) => total + donation.quantity, 0);
}
