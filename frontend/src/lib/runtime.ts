/**
 * Build-time runtime checks.
 *
 * Demo data is for local work only. A production build must have Cognito and
 * the API configured. The only way to run demo mode in production is to set
 * NEXT_PUBLIC_ALLOW_DEMO_MODE=true on purpose.
 */

import { isAuthConfigured } from "@/lib/auth/config";
import { isLiveApi } from "@/services/apiClient";

export function demoModeExplicitlyAllowed(): boolean {
  return (process.env.NEXT_PUBLIC_ALLOW_DEMO_MODE ?? "").trim().toLowerCase() === "true";
}

/** Demo mode is the default outside a production build. */
export function demoModeAllowed(): boolean {
  return demoModeExplicitlyAllowed() || process.env.NODE_ENV !== "production";
}

/**
 * A short reason why this build cannot serve real data, or null when it can.
 */
export function productionConfigProblem(): string | null {
  if (process.env.NODE_ENV !== "production" || demoModeExplicitlyAllowed()) {
    return null;
  }
  if (!isAuthConfigured()) {
    return "This production build has no Cognito configuration. Set NEXT_PUBLIC_AWS_REGION, NEXT_PUBLIC_COGNITO_USER_POOL_ID and NEXT_PUBLIC_COGNITO_CLIENT_ID, then rebuild.";
  }
  if (!isLiveApi()) {
    return "This production build has no API base URL. Set NEXT_PUBLIC_API_BASE_URL and NEXT_PUBLIC_USE_MOCK_DATA=false, then rebuild.";
  }
  return null;
}
