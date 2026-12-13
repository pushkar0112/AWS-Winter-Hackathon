"use client";

import { AlertTriangle } from "lucide-react";

import { productionConfigProblem } from "@/lib/runtime";

/**
 * Stops a production build from quietly serving demo data. The check runs in
 * the browser, where the NEXT_PUBLIC_* values are already inlined.
 */
export function RuntimeConfigGuard({ children }: { children: React.ReactNode }) {
  const problem = productionConfigProblem();

  if (!problem) {
    return <>{children}</>;
  }

  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-6">
      <div className="w-full max-w-md rounded-xl border border-accent-200 bg-accent-50 p-6">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-accent-600 shadow-sm">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-3 text-base font-semibold text-navy">This build is not configured</h1>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-accent-700">{problem}</p>
        <p className="mt-3 text-[11.5px] leading-relaxed text-ink-muted">
          Demo data is blocked in a production build. For a deliberate demo deployment, set
          NEXT_PUBLIC_ALLOW_DEMO_MODE=true.
        </p>
      </div>
    </div>
  );
}
