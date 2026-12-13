/**
 * Cognito configuration from public environment variables.
 *
 * Only these values are public: the region, the user pool id and the app
 * client id. No AWS access key or secret belongs in the browser.
 */

export type TokenUse = "id" | "access";

export interface AuthConfig {
  region: string;
  userPoolId: string;
  clientId: string;
  tokenUse: TokenUse;
}

function read(value: string | undefined): string {
  return (value ?? "").trim();
}

export function getAuthConfig(): AuthConfig {
  return {
    region: read(process.env.NEXT_PUBLIC_AWS_REGION),
    userPoolId: read(process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID),
    clientId: read(process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID),
    tokenUse:
      read(process.env.NEXT_PUBLIC_COGNITO_TOKEN_USE).toLowerCase() === "access"
        ? "access"
        : "id",
  };
}

/** True only when all three Cognito values are present. */
export function isAuthConfigured(): boolean {
  const config = getAuthConfig();
  return Boolean(config.region && config.userPoolId && config.clientId);
}
