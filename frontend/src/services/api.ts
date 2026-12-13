/**
 * Thin mock transport for the first phase.
 *
 * Every service returns a Promise so that the UI already handles the same
 * loading and error states it will use when the Python + API Gateway
 * backend replaces these functions. No credentials belong in this layer.
 */

const LATENCY_MS = 240;

export async function mockRequest<T>(payload: T): Promise<T> {
  await new Promise((resolve) => {
    setTimeout(resolve, LATENCY_MS);
  });
  return payload;
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createReference(prefix: string, sequence: number): string {
  return `${prefix}-${sequence}`;
}
