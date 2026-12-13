"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type QueryStatus = "loading" | "success" | "error";

export interface QueryState<T> {
  status: QueryStatus;
  data: T | null;
  error: string | null;
  reload: () => void;
}

/**
 * Runs a mock service loader with real loading and error states.
 * The loader is kept in a ref so pages can pass inline functions safely.
 */
export function useMockQuery<T>(loader: () => Promise<T>): QueryState<T> {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [status, setStatus] = useState<QueryStatus>("loading");
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const result = await loaderRef.current();
      setData(result);
      setStatus("success");
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Could not load data.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { status, data, error, reload: load };
}
