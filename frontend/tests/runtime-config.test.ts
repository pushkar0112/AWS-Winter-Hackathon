import { afterEach, describe, expect, it, vi } from "vitest";

import {
  demoModeAllowed,
  demoModeExplicitlyAllowed,
  productionConfigProblem,
} from "@/lib/runtime";

const BASE = "https://abc123.execute-api.us-east-1.amazonaws.com/v1";

function useProduction(): void {
  vi.stubEnv("NODE_ENV", "production");
}

function configureCognito(): void {
  vi.stubEnv("NEXT_PUBLIC_AWS_REGION", "us-east-1");
  vi.stubEnv("NEXT_PUBLIC_COGNITO_USER_POOL_ID", "us-east-1_TESTPOOL");
  vi.stubEnv("NEXT_PUBLIC_COGNITO_CLIENT_ID", "client123");
}

function configureApi(): void {
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
  vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("production configuration guard", () => {
  it("blocks a production build without Cognito values", () => {
    useProduction();

    expect(productionConfigProblem()).toContain("Cognito");
    expect(demoModeAllowed()).toBe(false);
  });

  it("blocks a production build without an API base URL", () => {
    useProduction();
    configureCognito();

    expect(productionConfigProblem()).toContain("API base URL");
  });

  it("blocks a production build that still asks for mock data", () => {
    useProduction();
    configureCognito();
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "true");

    expect(productionConfigProblem()).toContain("API base URL");
  });

  it("allows a fully configured production build", () => {
    useProduction();
    configureCognito();
    configureApi();

    expect(productionConfigProblem()).toBeNull();
    expect(demoModeAllowed()).toBe(false);
  });

  it("allows demo data in a development build", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(productionConfigProblem()).toBeNull();
    expect(demoModeAllowed()).toBe(true);
  });

  it("allows a deliberate production demo only with the opt-in flag", () => {
    useProduction();
    vi.stubEnv("NEXT_PUBLIC_ALLOW_DEMO_MODE", "true");

    expect(demoModeExplicitlyAllowed()).toBe(true);
    expect(demoModeAllowed()).toBe(true);
    expect(productionConfigProblem()).toBeNull();
  });

  it("does not treat a different value as the opt-in", () => {
    useProduction();
    vi.stubEnv("NEXT_PUBLIC_ALLOW_DEMO_MODE", "yes");

    expect(demoModeExplicitlyAllowed()).toBe(false);
  });
});
