import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  apiBaseUrl,
  apiRequest,
  isLiveApi,
  isTrustedApiUrl,
  setApiTokenProvider,
  setUnauthorizedHandler,
} from "@/services/apiClient";

const BASE = "https://abc123.execute-api.us-east-1.amazonaws.com/v1";

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  setApiTokenProvider(null);
  setUnauthorizedHandler(null);
});

describe("API mode", () => {
  it("stays in mock mode without a base URL", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    expect(apiBaseUrl()).toBe("");
    expect(isLiveApi()).toBe(false);
  });

  it("stays in mock mode when NEXT_PUBLIC_USE_MOCK_DATA is true", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "true");
    expect(isLiveApi()).toBe(false);
  });

  it("goes live with an https base URL", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", `${BASE}/`);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    expect(apiBaseUrl()).toBe(BASE);
    expect(isLiveApi()).toBe(true);
  });

  it("refuses a plain http API that is not local", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://api.example.com/v1");
    expect(isTrustedApiUrl("http://api.example.com/v1")).toBe(false);
    expect(isLiveApi()).toBe(false);
  });

  it("allows plain http for a local address", () => {
    expect(isTrustedApiUrl("http://127.0.0.1:8080/v1")).toBe(true);
    expect(isTrustedApiUrl("http://localhost:8080/v1")).toBe(true);
  });

  it("rejects mock mode requests with no base URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");

    await expect(apiRequest("/donations")).rejects.toMatchObject({
      code: "API_NOT_CONFIGURED",
    });
  });
});

describe("API requests", () => {
  it("sends the Cognito token to the configured API", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    const fetchMock = stubFetch(jsonResponse(200, { data: [{ id: "DON-1" }] }));
    setApiTokenProvider(async () => "cognito-token");

    const result = await apiRequest<Array<{ id: string }>>("/donations");

    expect(result).toEqual([{ id: "DON-1" }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/donations`);
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("cognito-token");
  });

  it("does not add an Authorization header without a token", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    const fetchMock = stubFetch(jsonResponse(200, { data: [] }));

    await apiRequest("/collection-centers");

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it("reports a 403 with the API error code", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    stubFetch(
      jsonResponse(403, {
        error: { code: "FORBIDDEN", message: "You do not have access to this resource." },
      }),
    );

    await expect(apiRequest("/inventory")).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
  });

  it("clears the session on a 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    stubFetch(
      jsonResponse(401, {
        error: { code: "SESSION_EXPIRED", message: "Your session has expired." },
      }),
    );
    const handler = vi.fn();
    setUnauthorizedHandler(handler);

    const error = await apiRequest("/donations").catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("SESSION_EXPIRED");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("reports a network failure", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(apiRequest("/donations")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });

  it("refuses an absolute path that points to another host", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");

    await expect(apiRequest("https://evil.example.com/steal")).rejects.toMatchObject({
      code: "INVALID_API_PATH",
    });
  });

  it("refuses an insecure base URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://api.example.com/v1");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_DATA", "false");

    await expect(apiRequest("/donations")).rejects.toMatchObject({
      code: "INSECURE_API_URL",
    });
  });
});
