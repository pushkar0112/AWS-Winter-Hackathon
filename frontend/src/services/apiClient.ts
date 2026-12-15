/**
 * Live API client.
 *
 * The app stays on the in-memory demo data until NEXT_PUBLIC_API_BASE_URL is
 * set and NEXT_PUBLIC_USE_MOCK_DATA is not "true". The base URL includes the
 * stage, for example https://abc123.execute-api.us-east-1.amazonaws.com/v1
 *
 * The token comes from a provider that the auth layer registers. The client
 * only sends it to the configured API base URL, and only over HTTPS (HTTP is
 * allowed for a local address during development).
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

interface DevIdentity {
  id: string;
  role: string;
  name: string;
  shelterId?: string;
}

function devIdentityForPath(pathname: string): DevIdentity {
  if (pathname.startsWith("/shelter")) {
    return { id: "shelter-user-1", role: "shelter", name: "Cedar House", shelterId: "shelter-01" };
  }
  if (pathname.startsWith("/volunteer")) {
    return { id: "volunteer-207", role: "volunteer", name: "Sam Ortiz" };
  }
  if (pathname.startsWith("/donor")) {
    return { id: "donor-1042", role: "donor", name: "Maya Chen" };
  }
  return { id: "admin-001", role: "admin", name: "Alex Mercer" };
}

export function apiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
}

export function isTrustedApiUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && LOCAL_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function isLiveApi(): boolean {
  if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true") return false;
  const url = apiBaseUrl();
  return url.length > 0 && isTrustedApiUrl(url);
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

type TokenProvider = () => Promise<string | null>;
type UnauthorizedHandler = (error: ApiError) => void;

let tokenProvider: TokenProvider | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Called by the auth layer after sign-in and on a restored session. */
export function setApiTokenProvider(provider: TokenProvider | null): void {
  tokenProvider = provider;
}

/** Called on a 401 so the auth layer can clear the session. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT";
  body?: unknown;
  signal?: AbortSignal;
}

interface SuccessBody<T> {
  data: T;
  meta?: { nextCursor?: string | null };
}

interface ErrorBody {
  error?: { code?: string; message?: string };
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const base = apiBaseUrl();
  if (!base) {
    throw new ApiError("The API is not configured.", "API_NOT_CONFIGURED", 0);
  }
  if (!isTrustedApiUrl(base)) {
    throw new ApiError("The API base URL must use HTTPS.", "INSECURE_API_URL", 0);
  }
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new ApiError("The API path is not valid.", "INVALID_API_PATH", 0);
  }

  const baseOrigin = new URL(base).origin;
  const url = `${base}${path}`;
  if (new URL(url).origin !== baseOrigin) {
    throw new ApiError("The API path points to another host.", "UNTRUSTED_API_HOST", 0);
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = tokenProvider ? await tokenProvider() : null;
  if (token) {
    // The REST API Cognito authorizer expects the raw token, not "Bearer ...".
    headers.Authorization = token;
  }

  // Local development only: the dev backend accepts identity headers when
  // Cognito is not configured. This is never enabled in a production build.
  if (process.env.NEXT_PUBLIC_DEV_AUTH === "true") {
    const devIdentity = devIdentityForPath(
      typeof window !== "undefined" ? window.location.pathname : "",
    );
    headers["x-dev-user-id"] = devIdentity.id;
    headers["x-dev-user-role"] = devIdentity.role;
    headers["x-dev-user-name"] = devIdentity.name;
    if (devIdentity.shelterId) {
      headers["x-dev-shelter-id"] = devIdentity.shelterId;
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch {
    throw new ApiError("The server could not be reached.", "NETWORK_ERROR", 0);
  }

  const payload = (await response.json().catch(() => null)) as
    | SuccessBody<T>
    | ErrorBody
    | null;

  if (!response.ok) {
    const error = (payload as ErrorBody | null)?.error;
    const message = error?.message ?? "The request failed.";

    if (response.status === 401) {
      const unauthorized = new ApiError(
        message || "Your session has expired. Sign in again.",
        error?.code ?? "SESSION_EXPIRED",
        401,
      );
      unauthorizedHandler?.(unauthorized);
      throw unauthorized;
    }

    throw new ApiError(
      message,
      error?.code ?? (response.status === 403 ? "FORBIDDEN" : "REQUEST_FAILED"),
      response.status,
    );
  }

  return (payload as SuccessBody<T> | null)?.data as T;
}

// ---------------------------------------------------------------------------
// Direct upload to S3 with a presigned URL
// ---------------------------------------------------------------------------

export interface PresignedUpload {
  uploadUrl: string;
  headers: Record<string, string>;
}

export function isTrustedUploadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && LOCAL_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * PUT one file straight to S3.
 *
 * Only the headers the API signed are sent. No API token goes to S3, and the
 * URL must be HTTPS (or a local address while developing).
 */
export function uploadFileToPresignedUrl(
  target: PresignedUpload,
  file: Blob,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isTrustedUploadUrl(target.uploadUrl)) {
      reject(new ApiError("The upload URL must use HTTPS.", "INSECURE_UPLOAD_URL", 0));
      return;
    }

    const request = new XMLHttpRequest();
    request.open("PUT", target.uploadUrl, true);
    for (const [name, value] of Object.entries(target.headers)) {
      request.setRequestHeader(name, value);
    }

    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.min(1, event.loaded / event.total));
      }
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(1);
        resolve();
        return;
      }
      if (request.status === 403) {
        // An expired signature and a refused signature both answer 403.
        reject(
          new ApiError(
            "The upload link has expired. Add the photos again.",
            "UPLOAD_URL_EXPIRED",
            403,
          ),
        );
        return;
      }
      if (request.status === 400) {
        reject(
          new ApiError(
            "Storage rejected this file. Check the type and size, then try again.",
            "UPLOAD_REJECTED",
            400,
          ),
        );
        return;
      }
      reject(new ApiError("The image upload failed.", "UPLOAD_FAILED", request.status));
    };
    request.onerror = () => {
      reject(
        new ApiError(
          "The image upload could not reach storage.",
          "UPLOAD_NETWORK_ERROR",
          0,
        ),
      );
    };
    request.onabort = () => {
      reject(new ApiError("The image upload was cancelled.", "UPLOAD_ABORTED", 0));
    };

    request.send(file);
  });
}
