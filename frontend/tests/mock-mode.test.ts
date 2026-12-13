import { afterEach, describe, expect, it, vi } from "vitest";

import { listDonations, createDonation, listCollectionCenters } from "@/services/donations";
import { listInventory } from "@/services/shelters";
import { listTasks } from "@/services/volunteers";
import { isLiveApi } from "@/services/apiClient";

const BASE = "https://abc123.execute-api.us-east-1.amazonaws.com/v1";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("mock mode", () => {
  it("serves demo data with no API base URL and no network", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("fetch must not run in mock mode");
      }),
    );

    expect(isLiveApi()).toBe(false);
    expect((await listDonations()).length).toBeGreaterThan(0);
    expect((await listCollectionCenters()).length).toBeGreaterThan(0);
    expect((await listInventory()).length).toBeGreaterThan(0);
    expect((await listTasks()).length).toBeGreaterThan(0);
  });

  it("keeps mock data when the base URL exists but the mock flag is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "true");

    expect(isLiveApi()).toBe(false);
    expect((await listDonations()).length).toBeGreaterThan(0);
  });

  it("still creates a donation in the demo store", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    const before = await listDonations();

    const created = await createDonation(
      {
        category: "blanket",
        quantity: 3,
        condition: "new",
        collectionCenterId: "center-lincoln",
        notes: "Test drop-off",
      },
      { id: "donor-1", name: "Test Donor" },
    );

    // Photos arrive later through the upload flow.
    expect(created.photoCount).toBe(0);
    expect((await listDonations()).length).toBe(before.length + 1);
  });
});

describe("live mode", () => {
  it("calls the API when a base URL is set and the mock flag is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    expect(isLiveApi()).toBe(true);
    expect(await listDonations()).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
