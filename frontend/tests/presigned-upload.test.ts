import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, uploadFileToPresignedUrl } from "@/services/apiClient";

/**
 * A small XMLHttpRequest stand-in. The upload helper is the only code under
 * test; S3 is never contacted.
 */
class FakeXHR {
  static instances: FakeXHR[] = [];
  static nextStatus = 200;
  static failure: "error" | "abort" | null = null;

  upload = { onprogress: null as ((event: ProgressEvent) => void) | null };
  status = 0;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
    FakeXHR.instances.push(this);
  }

  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value;
  }

  send(body: unknown): void {
    this.body = body;
    queueMicrotask(() => {
      if (FakeXHR.failure === "error") {
        this.onerror?.();
        return;
      }
      if (FakeXHR.failure === "abort") {
        this.onabort?.();
        return;
      }
      this.upload.onprogress?.({
        lengthComputable: true,
        loaded: 50,
        total: 100,
      } as unknown as ProgressEvent);
      this.status = FakeXHR.nextStatus;
      this.onload?.();
    });
  }
}

const target = {
  uploadUrl: "https://images-bucket.s3.amazonaws.com/key?X-Amz-Signature=test",
  headers: { "Content-Type": "image/jpeg", "x-amz-server-side-encryption": "AES256" },
};

beforeEach(() => {
  FakeXHR.instances = [];
  FakeXHR.nextStatus = 200;
  FakeXHR.failure = null;
  vi.stubGlobal("XMLHttpRequest", FakeXHR as unknown as typeof XMLHttpRequest);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("direct S3 upload", () => {
  it("sends a PUT with only the signed headers and no API token", async () => {
    const file = new File([new Uint8Array(10)], "a.jpg", { type: "image/jpeg" });
    const progress: number[] = [];

    await uploadFileToPresignedUrl(target, file, (fraction) => progress.push(fraction));

    const request = FakeXHR.instances[0];
    expect(request?.method).toBe("PUT");
    expect(request?.url).toBe(target.uploadUrl);
    expect(request?.headers).toEqual(target.headers);
    expect(request?.headers).not.toHaveProperty("Authorization");
    expect(request?.body).toBe(file);
    expect(progress).toEqual([0.5, 1]);
  });

  it("refuses a plain HTTP upload URL", async () => {
    await expect(
      uploadFileToPresignedUrl(
        { ...target, uploadUrl: "http://evil.example.com/key" },
        new Blob(["x"]),
      ),
    ).rejects.toMatchObject({ code: "INSECURE_UPLOAD_URL" });

    expect(FakeXHR.instances).toHaveLength(0);
  });

  it("allows localhost over HTTP for development", async () => {
    await uploadFileToPresignedUrl(
      { ...target, uploadUrl: "http://localhost:4566/bucket/key" },
      new Blob(["x"]),
    );

    expect(FakeXHR.instances).toHaveLength(1);
  });

  it("tells the user when the upload link has expired", async () => {
    // S3 answers 403 for an expired or refused signature.
    FakeXHR.nextStatus = 403;

    await expect(uploadFileToPresignedUrl(target, new Blob(["x"]))).rejects.toMatchObject({
      code: "UPLOAD_URL_EXPIRED",
      status: 403,
    });
  });

  it("reports a file that storage rejected", async () => {
    FakeXHR.nextStatus = 400;

    await expect(uploadFileToPresignedUrl(target, new Blob(["x"]))).rejects.toMatchObject({
      code: "UPLOAD_REJECTED",
      status: 400,
    });
  });

  it("reports any other storage failure", async () => {
    FakeXHR.nextStatus = 500;

    await expect(uploadFileToPresignedUrl(target, new Blob(["x"]))).rejects.toMatchObject({
      code: "UPLOAD_FAILED",
      status: 500,
    });
  });

  it("reports a network failure", async () => {
    FakeXHR.failure = "error";

    await expect(uploadFileToPresignedUrl(target, new Blob(["x"]))).rejects.toMatchObject({
      code: "UPLOAD_NETWORK_ERROR",
    });
  });

  it("reports an aborted upload", async () => {
    FakeXHR.failure = "abort";

    const error = await uploadFileToPresignedUrl(target, new Blob(["x"])).catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("UPLOAD_ABORTED");
  });
});
