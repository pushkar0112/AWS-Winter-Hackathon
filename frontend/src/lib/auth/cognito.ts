/**
 * Cognito calls used by the app.
 *
 * This module wraps AWS Amplify Auth so pages never call it directly. It also
 * turns Amplify errors into short messages the UI can show.
 */

import { Amplify } from "aws-amplify";
import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  resetPassword,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";

import { getAuthConfig, isAuthConfigured } from "@/lib/auth/config";
import { AuthFlowError, toAuthFlowError } from "@/lib/auth/errors";
import { parseGroups, roleFromGroups } from "@/lib/auth/roles";
import type { Role } from "@/types";

export interface AuthUser {
  id: string;
  email: string | null;
  name: string;
  role: Role | null;
  groups: string[];
  shelterId: string | null;
}

export interface SessionTokens {
  /** Token sent to the API. It is null without a session. */
  token: string | null;
  idToken: string | null;
  user: AuthUser | null;
}

export interface RegistrationInput {
  name: string;
  email: string;
  password: string;
  role: Extract<Role, "donor" | "volunteer" | "shelter">;
}

const EMPTY_SESSION: SessionTokens = { token: null, idToken: null, user: null };

let configured = false;

export function configureCognito(): void {
  if (configured) return;

  const config = getAuthConfig();
  if (!config.region || !config.userPoolId || !config.clientId) {
    throw new AuthFlowError(
      "Authentication is not configured for this build.",
      "AUTH_NOT_CONFIGURED",
    );
  }

  Amplify.configure(
    {
      Auth: {
        Cognito: {
          userPoolId: config.userPoolId,
          userPoolClientId: config.clientId,
          loginWith: { email: true },
        },
      },
    },
    { ssr: true },
  );
  configured = true;
}

function userFromClaims(
  claims: Record<string, unknown>,
  fallbackId: string | undefined,
): AuthUser {
  const groups = parseGroups(claims["cognito:groups"]);
  const email = typeof claims.email === "string" ? claims.email : null;
  const name =
    (typeof claims.name === "string" && claims.name.trim()) ||
    (email ? email.split("@")[0] : undefined) ||
    "Blanket Run user";
  const shelterId =
    typeof claims["custom:shelterId"] === "string" && claims["custom:shelterId"].trim()
      ? claims["custom:shelterId"]
      : null;

  return {
    id: String(claims.sub ?? fallbackId ?? ""),
    email,
    name,
    role: roleFromGroups(groups),
    groups,
    shelterId,
  };
}

/** Read the current session. Returns an empty session when there is none. */
export async function readSession(): Promise<SessionTokens> {
  if (!isAuthConfigured()) return EMPTY_SESSION;

  try {
    configureCognito();
    const session = await fetchAuthSession();
    const idToken = session.tokens?.idToken;
    const accessToken = session.tokens?.accessToken;
    if (!idToken || !accessToken) return EMPTY_SESSION;

    const claims = idToken.payload as Record<string, unknown>;
    const user = userFromClaims(claims, session.userSub ?? accessToken.payload.sub);
    const token =
      getAuthConfig().tokenUse === "access"
        ? accessToken.toString()
        : idToken.toString();

    return { token, idToken: idToken.toString(), user };
  } catch {
    return EMPTY_SESSION;
  }
}

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<AuthUser> {
  try {
    configureCognito();
    const result = await signIn({ username: email.trim(), password });

    if (result.nextStep.signInStep === "CONFIRM_SIGN_UP") {
      throw new AuthFlowError(
        "Confirm your email address first. Use the code we sent at registration.",
        "EMAIL_NOT_CONFIRMED",
      );
    }
    if (!result.isSignedIn) {
      throw new AuthFlowError(
        "This account needs an extra sign-in step. Contact your coordinator.",
        "ADDITIONAL_STEP_REQUIRED",
      );
    }
  } catch (error) {
    throw toAuthFlowError(error);
  }

  const session = await readSession();
  if (!session.user) {
    throw new AuthFlowError(
      "Signed in, but the session could not be read. Try again.",
      "SESSION_UNAVAILABLE",
    );
  }
  return session.user;
}

export async function registerAccount(
  input: RegistrationInput,
): Promise<{ needsConfirmation: boolean; email: string }> {
  const email = input.email.trim();

  try {
    configureCognito();
    const result = await signUp({
      username: email,
      password: input.password,
      options: {
        userAttributes: {
          email,
          name: input.name.trim(),
          // Recorded as a request only. An administrator assigns the real role
          // with a Cognito group. The backend does not trust this attribute.
          "custom:role": input.role,
        },
      },
    });

    return {
      needsConfirmation: result.nextStep.signUpStep === "CONFIRM_SIGN_UP",
      email,
    };
  } catch (error) {
    throw toAuthFlowError(error);
  }
}

export async function confirmEmail(email: string, code: string): Promise<void> {
  try {
    configureCognito();
    await confirmSignUp({ username: email.trim(), confirmationCode: code.trim() });
  } catch (error) {
    throw toAuthFlowError(error);
  }
}

export async function resendEmailCode(email: string): Promise<void> {
  try {
    configureCognito();
    await resendSignUpCode({ username: email.trim() });
  } catch (error) {
    throw toAuthFlowError(error);
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    configureCognito();
    await resetPassword({ username: email.trim() });
  } catch (error) {
    throw toAuthFlowError(error);
  }
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string,
): Promise<void> {
  try {
    configureCognito();
    await confirmResetPassword({
      username: email.trim(),
      confirmationCode: code.trim(),
      newPassword,
    });
  } catch (error) {
    throw toAuthFlowError(error);
  }
}

export async function signOutUser(): Promise<void> {
  if (!isAuthConfigured()) return;
  try {
    configureCognito();
    await signOut();
  } catch {
    // A failed sign-out must not keep the user on a protected page.
  }
}
