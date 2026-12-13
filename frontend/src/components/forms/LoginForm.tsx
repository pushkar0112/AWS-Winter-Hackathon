"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Info, KeyRound, LogIn, MailCheck } from "lucide-react";

import { useAuth } from "@/components/auth/AuthProvider";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { isAuthConfigured } from "@/lib/auth/config";
import { confirmPasswordReset, requestPasswordReset } from "@/lib/auth/cognito";
import { authErrorMessage, isEmailNotConfirmed } from "@/lib/auth/errors";
import { homeForRole, roleLabels } from "@/lib/auth/roles";
import { roleNavigation } from "@/lib/navigation";
import type { Role } from "@/types";

const quickRoles: Role[] = ["admin", "donor", "volunteer", "shelter"];

type Mode = "signin" | "forgot" | "reset";

function safeNextPath(): string | null {
  if (typeof window === "undefined") return null;
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

export function LoginForm() {
  const router = useRouter();
  const configured = isAuthConfigured();
  const { status, user, signIn, signOut, error: sessionError } = useAuth();

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!configured) {
    return <DemoSignIn />;
  }

  if (status === "authenticated" && user?.role) {
    return (
      <div className="rounded-xl border border-success-100 bg-success-50 p-6" role="status">
        <h1 className="text-lg font-semibold text-navy">You are already signed in</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          {user.name} · {roleLabels[user.role]}
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            href={homeForRole(user.role)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-700"
          >
            Open dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <PrimaryButton
            variant="secondary"
            onClick={() => {
              void signOut();
            }}
          >
            Sign out
          </PrimaryButton>
        </div>
      </div>
    );
  }

  if (configured && status === "authenticated" && !user?.role) {
    return (
      <div className="rounded-xl border border-accent-200 bg-accent-50 p-6" role="status">
        <h1 className="text-lg font-semibold text-navy">Signed in, but no role is assigned</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-accent-600">
          A coordinator must add your account to a Blanket Run group before you can open a
          dashboard. Then sign in again.
        </p>
        <PrimaryButton
          variant="secondary"
          className="mt-4"
          onClick={() => {
            void signOut();
          }}
        >
          Sign out
        </PrimaryButton>
      </div>
    );
  }

  const handleSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setNeedsConfirmation(false);
    setBusy(true);
    try {
      const signedIn = await signIn(email, password);
      const target = safeNextPath() ?? (signedIn.role ? homeForRole(signedIn.role) : null);
      if (target) {
        router.replace(target);
        router.refresh();
      } else {
        setNotice("Signed in. A coordinator must assign your role before you can continue.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause));
      setNeedsConfirmation(isEmailNotConfirmed(cause));
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await requestPasswordReset(email);
      setMode("reset");
      setNotice("We sent a reset code to your email address.");
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await confirmPasswordReset(email, code, newPassword);
      setMode("signin");
      setPassword("");
      setCode("");
      setNewPassword("");
      setNotice("Your password is updated. Sign in with the new password.");
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-navy">
        Sign in to Blanket Run
      </h1>
      <p className="mt-1.5 text-sm text-ink-muted">
        Use your workspace account. Donors, volunteers, shelters and administrators share one
        entry point.
      </p>

      {sessionError ? <Alert tone="warning">{sessionError}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="info">{notice}</Alert> : null}

      {needsConfirmation ? (
        <p className="mt-3 text-[12px] text-ink-muted">
          Already have the code?{" "}
          <Link href="/register" className="font-medium text-winter-700 hover:text-winter-600">
            Verify your email
          </Link>
        </p>
      ) : null}

      {mode === "signin" ? (
        <form className="mt-6 space-y-4" onSubmit={handleSignIn}>
          <div>
            <label htmlFor="login-email" className="field-label">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@organization.org"
              className="field-input"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="field-label">
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setMode("forgot");
                  setError(null);
                  setNotice(null);
                }}
                className="mb-1.5 text-[11px] font-medium text-winter-700 hover:text-winter-600"
              >
                Forgot password?
              </button>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="field-input"
            />
          </div>

          <PrimaryButton
            type="submit"
            fullWidth
            isLoading={busy}
            icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
          >
            Sign in
          </PrimaryButton>
        </form>
      ) : null}

      {mode === "forgot" ? (
        <form className="mt-6 space-y-4" onSubmit={handleRequestReset}>
          <div>
            <label htmlFor="reset-email" className="field-label">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@organization.org"
              className="field-input"
            />
          </div>
          <PrimaryButton
            type="submit"
            fullWidth
            isLoading={busy}
            icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
          >
            Send reset code
          </PrimaryButton>
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setNotice(null);
            }}
            className="w-full text-center text-[12.5px] text-ink-muted hover:text-navy"
          >
            Back to sign in
          </button>
        </form>
      ) : null}

      {mode === "reset" ? (
        <form className="mt-6 space-y-4" onSubmit={handleConfirmReset}>
          <div>
            <label htmlFor="reset-code" className="field-label">
              Reset code
            </label>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="123456"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="reset-password" className="field-label">
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="At least 10 characters"
              className="field-input"
            />
          </div>
          <PrimaryButton type="submit" fullWidth isLoading={busy}>
            Set new password
          </PrimaryButton>
        </form>
      ) : null}

      <p className="mt-6 text-[12.5px] text-ink-muted">
        New to Blanket Run?{" "}
        <Link href="/register" className="font-medium text-winter-700 hover:text-winter-600">
          Create an account
        </Link>
      </p>
    </div>
  );
}

function Alert({ tone, children }: { tone: "info" | "warning" | "error"; children: React.ReactNode }) {
  const styles = {
    info: "border-winter-200 bg-winter-50 text-winter-700",
    warning: "border-accent-200 bg-accent-50 text-accent-600",
    error: "border-danger-200 bg-danger-50 text-danger-700",
  } as const;

  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`mt-4 rounded-lg border px-3.5 py-2.5 text-[12px] leading-relaxed ${styles[tone]}`}
    >
      {children}
    </p>
  );
}

/** Demo build without Cognito values: keep the existing open demo access. */
function DemoSignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState(false);

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-navy">Sign in to Blanket Run</h1>
      <p className="mt-1.5 text-sm text-ink-muted">
        Use your workspace account. Donors, volunteers, shelters and administrators share one entry point.
      </p>

      <div className="mt-5 flex items-start gap-2 rounded-lg border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-accent-600">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <p>
          <span className="font-semibold">Demo mode.</span> Add the Cognito environment values
          to enable real sign-in. The demo dashboards stay open below.
        </p>
      </div>

      <form
        className="mt-6 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(true);
        }}
      >
        <div>
          <label htmlFor="login-email" className="field-label">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@organization.org"
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="field-label">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className="field-input"
          />
        </div>

        <PrimaryButton type="submit" fullWidth icon={<LogIn className="h-4 w-4" aria-hidden="true" />}>
          Sign in
        </PrimaryButton>
      </form>

      {notice ? (
        <p
          className="mt-3 rounded-lg border border-winter-200 bg-winter-50 px-3.5 py-2.5 text-[12px] text-winter-700"
          role="status"
        >
          Sign-in needs Cognito settings in this build. Choose a role below to explore the product.
        </p>
      ) : null}

      <div className="mt-7 border-t border-navy-100 pt-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-soft">
          Demo access
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {quickRoles.map((role) => (
            <Link
              key={role}
              href={roleNavigation[role].home}
              className="group flex items-center justify-between rounded-lg border border-navy-200 bg-white px-3 py-2.5 text-[12.5px] font-medium text-navy transition hover:border-winter-400 hover:bg-winter-50/50"
            >
              {roleNavigation[role].label.replace("Relief administrator", "Admin")}
              <ArrowRight className="h-3.5 w-3.5 text-ink-soft transition group-hover:text-winter-600" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>

      <p className="mt-6 text-[12.5px] text-ink-muted">
        New to Blanket Run?{" "}
        <Link href="/register" className="font-medium text-winter-700 hover:text-winter-600">
          Create an account
        </Link>
      </p>
    </div>
  );
}
