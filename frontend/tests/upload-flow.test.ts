import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Keep the real ApiError and isTrustedUploadUrl, replace the network calls.
vi.mock("@/services/apiClient", async () => {
  const actual =
    await vi.importActual<typeof import("@/services/apiClient")>("@/services/apiClient");
  return {
    ...actual,
    apiRequest: vi.fn(),
    isLiveApi: vi.fn(),
    uploadFileToPresignedUrl: vi.fn(),
  };
});

import { apiRequest, isLiveApi, uploadFileToPresignedUrl } from "@/services/apiClient";
import {
  createDonation,
  getDonationImages,
  uploadDonationPhotos,
} from "@/services/donations";
import type { UploadTarget } from "@/types";

const api = vi.mocked(apiRequest);
const live = vi.mocked(isLiveApi);
const put = vi.mocked(uploadFileToPresignedUrl);

function makeFile(name: string, type = "image/jpeg", bytes = 1024): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

function target(key: string, type = "image/jpeg"): UploadTarget {
  return {
    key,
    uploadUrl: `https://images-bucket.s3.amazonaws.com/${key}?X-Amz-Signature=test`,
    expiresIn: 300,
    headers: { "Content-Type": type, "x-amz-server-side-encryption": "AES256" },
  };
}

beforeEach(() => {
  if (typeof URL.createObjectURL !== "function") {
    Object.assign(URL, {
      createObjectURL: () => "blob:preview",
      revokeObjectURL: () => undefined,
    });
  }
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  api.mockReset();
  live.mockReset();
  put.mockReset();
});

describe("live upload flow", () => {
  it("asks for scoped presigned URLs, uploads each file, then confirms the keys", async () => {
    live.mockReturnValue(true);
    api
      .mockResolvedValueOnce({
        donationId: "DON-9",
        uploads: [target("donations/donor-1/DON-9/aaa.jpg"), target("donations/donor-1/DON-9/bbb.png", "image/png")],
      })
      .mockResolvedValueOnce({ id: "DON-9", photoCount: 2 });
    put.mockImplementation(async (_target, _file, onProgress) => {
      onProgress?.(0.5);
      onProgress?.(1);
    });

    const files = [makeFile("a.jpg"), makeFile("b.png", "image/png")];
    const progress: number[] = [];
    const updated = await uploadDonationPhotos("DON-9", files, (fraction) =>
      progress.push(fraction),
    );

    expect(api).toHaveBeenNthCalledWith(1, "/donations/upload-url", {
      method: "POST",
      body: {
        donationId: "DON-9",
        files: [
          { fileName: "a.jpg", contentType: "image/jpeg", size: 1024 },
          { fileName: "b.png", contentType: "image/png", size: 1024 },
        ],
      },
    });
    expect(put).toHaveBeenCalledTimes(2);
    expect(put.mock.calls[0]?.[0].uploadUrl).toContain("donations/donor-1/DON-9/aaa.jpg");
    expect(put.mock.calls[0]?.[1]).toBe(files[0]);
    expect(api).toHaveBeenNthCalledWith(2, "/donations/DON-9/confirm-upload", {
      method: "POST",
      body: { keys: ["donations/donor-1/DON-9/aaa.jpg", "donations/donor-1/DON-9/bbb.png"] },
    });
    expect(updated.photoCount).toBe(2);
    expect(progress.at(-1)).toBe(1);
  });

  it("reports combined progress across several files", async () => {
    live.mockReturnValue(true);
    api
      .mockResolvedValueOnce({
        donationId: "DON-10",
        uploads: [target("k1"), target("k2")],
      })
      .mockResolvedValueOnce({ id: "DON-10", photoCount: 2 });
    // Each file reports half, then all of it.
    put.mockImplementation(async (_target, _file, onProgress) => {
      onProgress?.(1);
    });

    const progress: number[] = [];
    await uploadDonationPhotos("DON-10", [makeFile("a.jpg"), makeFile("b.jpg")], (fraction) =>
      progress.push(fraction),
    );

    // After file one: 0.5. After file two: 1.
    expect(progress).toEqual([0.5, 1]);
  });

  it("does not confirm when an upload fails", async () => {
    live.mockReturnValue(true);
    api.mockResolvedValueOnce({
      donationId: "DON-11",
      uploads: [target("k1")],
    });
    put.mockRejectedValueOnce(new Error("The image upload failed."));

    await expect(uploadDonationPhotos("DON-11", [makeFile("a.jpg")])).rejects.toThrow(
      "The image upload failed.",
    );

    expect(api).toHaveBeenCalledTimes(1);
  });

  it("reads signed image URLs for a donation", async () => {
    live.mockReturnValue(true);
    api.mockResolvedValueOnce({
      donationId: "DON-9",
      images: [{ key: "k1", url: "https://signed.example/1" }],
      missing: [],
    });

    const result = await getDonationImages("DON-9");

    expect(api).toHaveBeenCalledWith("/donations/DON-9/images");
    expect(result.images).toHaveLength(1);
  });

  it("does not upload when no files are selected", async () => {
    live.mockReturnValue(true);
    api.mockResolvedValueOnce({ id: "DON-9", photoCount: 0 });

    const donation = await uploadDonationPhotos("DON-9", []);

    expect(donation.id).toBe("DON-9");
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith("/donations/DON-9");
  });
});

describe("demo upload flow", () => {
  it("stores local previews and makes no network call", async () => {
    live.mockReturnValue(false);
    const created = await createDonation(
      {
        category: "blanket",
        quantity: 2,
        condition: "new",
        collectionCenterId: "center-lincoln",
        notes: "",
      },
      { id: "donor-1", name: "Test Donor" },
    );

    const progress: number[] = [];
    const updated = await uploadDonationPhotos(
      created.id,
      [makeFile("a.jpg")],
      (fraction) => progress.push(fraction),
    );

    expect(api).not.toHaveBeenCalled();
    expect(updated.photoCount).toBe(1);
    expect(updated.photoKeys?.[0]).toBe("blob:preview");
    expect(progress.at(-1)).toBe(1);

    const images = await getDonationImages(created.id);
    expect(images.images).toHaveLength(1);
    expect(images.images[0]?.url).toBe("blob:preview");
    expect(images.missing).toEqual([]);
  });

  it("rejects a donation that does not exist in the demo store", async () => {
    live.mockReturnValue(false);

    await expect(uploadDonationPhotos("DON-missing", [makeFile("a.jpg")])).rejects.toThrow(
      "Donation not found.",
    );
  });
});
