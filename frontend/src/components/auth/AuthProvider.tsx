"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { isAuthConfigured } from "@/lib/auth/config";
import {
  readSession,
  signInWithPassword,
  signOutUser,
  type AuthUser,
} from "@/lib/auth/cognito";
import { authErrorMessage } from "@/lib/auth/errors";
import {
  setApiTokenProvider,
  setUnauthorizedHandler,
} from "@/services/apiClient";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "demo";

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_EXPIRED_PATH = "/login?reason=session";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isAuthConfigured();
  const [status, setStatus] = useState<AuthStatus>(configured ? "loading" : "demo");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const redirectingRef = useRef(false);

  const applyUser = useCallback((next: AuthUser | null) => {
    setUser(next);
    setStatus(next ? "authenticated" : "unauthenticated");
  }, []);

  const refresh = useCallback(async () => {
    if (!configured) {
      setStatus("demo");
      return;
    }
    const session = await readSession();
    applyUser(session.user);
  }, [configured, applyUser]);

  // Restore the session on the first load.
  useEffect(() => {
    if (!configured) return;

    let cancelled = false;
    void (async () => {
      try {
        const session = await readSession();
        if (cancelled) return;
        applyUser(session.user);
      } catch (cause) {
        if (cancelled) return;
        setError(authErrorMessage(cause));
        applyUser(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [configured, applyUser]);

  // Give the API client a token, and a way to react to a 401.
  useEffect(() => {
    if (!configured) return;

    setApiTokenProvider(async () => (await readSession()).token);
    setUnauthorizedHandler(() => {
      if (redirectingRef.current) return;
      redirectingRef.current = true;
      setUser(null);
      setStatus("unauthenticated");
      setError("Your session has expired. Sign in again.");
      if (
        typeof window !== "undefined" &&
        !window.location.pathname.startsWith("/login")
      ) {
        window.location.assign(SESSION_EXPIRED_PATH);
      }
    });

    return () => {
      setApiTokenProvider(null);
      setUnauthorizedHandler(null);
    };
  }, [configured]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setError(null);
      const next = await signInWithPassword(email, password);
      redirectingRef.current = false;
      applyUser(next);
      return next;
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    await signOutUser();
    redirectingRef.current = false;
    setError(null);
    applyUser(null);
  }, [applyUser]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, error, signIn, signOut, refresh }),
    [status, user, error, signIn, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return value;
}
