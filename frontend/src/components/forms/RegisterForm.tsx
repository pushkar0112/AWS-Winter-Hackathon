"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, HeartHandshake, Building2, Users } from "lucide-react";

import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { isAuthConfigured } from "@/lib/auth/config";
import {
  confirmEmail,
  registerAccount,
  resendEmailCode,
  type RegistrationInput,
} from "@/lib/auth/cognito";
import { authErrorMessage } from "@/lib/auth/errors";
import { cn } from "@/lib/format";
import type { Role } from "@/types";

type AccountRole = Extract<Role, "donor" | "volunteer" | "shelter">;

const roleOptions: Array<{
  value: AccountRole;
  label: string;
  hint: string;
  icon: typeof HeartHandshake;
}> = [
  { value: "donor", label: "Donor", hint: "Give items", icon: HeartHandshake },
  { value: "volunteer", label: "Volunteer", hint: "Deliver items", icon: Users },
  { value: "shelter", label: "Shelter", hint: "Request items", icon: Building2 },
];

const PASSWORD_HINT =
  "At least 10 characters, with an uppercase letter, a lowercase letter and a number.";

function passwordProblem(password: string): string | null {
  if (password.length < 10) return PASSWORD_HINT;
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return PASSWORD_HINT;
  }
  return null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterForm() {
  if (!isAuthConfigured()) {
    return <DemoRegister />;
  }
  return <CognitoRegister />;
}

// ---------------------------------------------------------------------------
// Real registration through Amazon Cognito
// ---------------------------------------------------------------------------

type Stage = "form" | "confirm" | "done";

type FieldErrors = Partial<Record<"name" | "email" | "password" | "terms", string>>;

function CognitoRegister() {
  const [role, setRole] = useState<AccountRole>("donor");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("form");
  const [busy, setBusy] = useState(false);

  const handleRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    if (name.trim().length < 2) nextErrors.name = "Enter your full name or organization name.";
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = "Enter a valid email address.";
    const passwordIssue = passwordProblem(password);
    if (passwordIssue) nextErrors.password = passwordIssue;
    if (!terms) nextErrors.terms = "Please accept the terms.";
    setErrors(nextErrors);
    setFormError(null);
    setNotice(null);

    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    try {
      const input: RegistrationInput = {
        name,
        email,
        password,
        role,
      };
      const result = await registerAccount(input);
      setName(name.trim());
      setEmail(result.email);
      setPassword("");
      if (result.needsConfirmation) {
        setStage("confirm");
        setNotice(`We sent a verification code to ${result.email}.`);
      } else {
        setStage("done");
      }
    } catch (cause) {
      setFormError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      await confirmEmail(email, code);
      setStage("done");
    } catch (cause) {
      setFormError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      await resendEmailCode(email);
      setNotice("A new code is on the way. It can take a minute to arrive.");
    } catch (cause) {
      setFormError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  if (stage === "done") {
    return (
      <div className="rounded-xl border border-success-100 bg-success-50 p-6" role="status">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-success shadow-sm">
          <Check className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-navy">Email verified</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-success-700">
          {email} can now sign in. A coordinator must add your account to the{" "}
          {roleOptions.find((option) => option.value === role)?.label.toLowerCase()} group before
          a dashboard opens.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-700"
          >
            Sign in
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  if (stage === "confirm") {
    return (
      <form onSubmit={handleConfirm} noValidate className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-navy">Verify your email</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Enter the code we sent to <span className="font-medium text-navy">{email}</span>.
          </p>
        </div>

        {formError ? <Alert tone="error">{formError}</Alert> : null}
        {notice ? <Alert tone="info">{notice}</Alert> : null}

        <div>
          <label htmlFor="verify-code" className="field-label">
            Verification code
          </label>
          <input
            id="verify-code"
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

        <PrimaryButton type="submit" fullWidth isLoading={busy}>
          Verify email
        </PrimaryButton>

        <div className="flex items-center justify-between text-[12px] text-ink-muted">
          <button
            type="button"
            onClick={() => {
              void handleResend();
            }}
            className="font-medium text-winter-700 hover:text-winter-600"
            disabled={busy}
          >
            Send a new code
          </button>
          <button
            type="button"
            onClick={() => {
              setStage("form");
              setFormError(null);
              setNotice(null);
            }}
            className="hover:text-navy"
          >
            Change email
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleRegister} noValidate className="space-y-5">
      <fieldset>
        <legend className="field-label">I want to join as a</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {roleOptions.map((option) => {
            const active = role === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "cursor-pointer rounded-lg border p-3 transition",
                  active
                    ? "border-winter-500 bg-winter-50/70 ring-1 ring-winter-500"
                    : "border-navy-200 bg-white hover:border-navy-300",
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={active}
                  onChange={() => setRole(option.value)}
                  className="sr-only"
                />
                <option.icon className={cn("h-4 w-4", active ? "text-winter-600" : "text-ink-soft")} aria-hidden="true" />
                <span className="mt-2 block text-[13px] font-medium text-navy">{option.label}</span>
                <span className="block text-[11px] text-ink-soft">{option.hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {formError ? <Alert tone="error">{formError}</Alert> : null}
      {notice ? <Alert tone="info">{notice}</Alert> : null}

      <div>
        <label htmlFor="register-name" className="field-label">
          {role === "shelter" ? "Shelter name" : "Full name"}
        </label>
        <input
          id="register-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={role === "shelter" ? "Hope Haven Shelter" : "Jordan Wells"}
          className="field-input"
          aria-invalid={errors.name ? true : undefined}
        />
        {errors.name ? <p className="mt-1.5 text-xs text-danger-700">{errors.name}</p> : null}
      </div>

      <div>
        <label htmlFor="register-email" className="field-label">
          Email address
        </label>
        <input
          id="register-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@organization.org"
          className="field-input"
          aria-invalid={errors.email ? true : undefined}
        />
        {errors.email ? <p className="mt-1.5 text-xs text-danger-700">{errors.email}</p> : null}
      </div>

      <div>
        <label htmlFor="register-password" className="field-label">
          Create a password
        </label>
        <input
          id="register-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="At least 10 characters"
          className="field-input"
          aria-invalid={errors.password ? true : undefined}
        />
        <p className="field-hint">{PASSWORD_HINT}</p>
        {errors.password ? (
          <p className="mt-1.5 text-xs text-danger-700">{errors.password}</p>
        ) : null}
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] leading-relaxed text-ink-muted">
          <input
            type="checkbox"
            checked={terms}
            onChange={(event) => setTerms(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-navy-300 text-winter-600 focus:ring-winter-500"
          />
          <span>
            I understand that records are shared only with the people allowed to see them, and
            that a coordinator must approve my role.
          </span>
        </label>
        {errors.terms ? <p className="mt-1.5 text-xs text-danger-700">{errors.terms}</p> : null}
      </div>

      <PrimaryButton type="submit" fullWidth isLoading={busy}>
        Create account
      </PrimaryButton>

      <p className="text-center text-[12.5px] text-ink-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-winter-700 hover:text-winter-600">
          Sign in
        </Link>
      </p>

      <p className="text-center text-[12px] text-ink-soft">
        Have a code already?{" "}
        <button
          type="button"
          onClick={() => {
            setStage("confirm");
            setNotice(null);
            setFormError(null);
          }}
          className="font-medium text-winter-700 hover:text-winter-600"
        >
          Verify your email
        </button>
      </p>
    </form>
  );
}

function Alert({ tone, children }: { tone: "info" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3.5 py-2.5 text-[12px] leading-relaxed",
        tone === "error"
          ? "border-danger-200 bg-danger-50 text-danger-700"
          : "border-winter-200 bg-winter-50 text-winter-700",
      )}
    >
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Demo registration without Cognito values
// ---------------------------------------------------------------------------

type DemoFieldErrors = Partial<Record<"name" | "email" | "city" | "terms", string>>;

function DemoRegister() {
  const [role, setRole] = useState<AccountRole>("donor");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("Chicago, IL");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<DemoFieldErrors>({});
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: DemoFieldErrors = {};
    if (name.trim().length < 2) nextErrors.name = "Enter your full name or organization name.";
    if (!EMAIL_PATTERN.test(email)) nextErrors.email = "Enter a valid email address.";
    if (city.trim().length < 2) nextErrors.city = "Enter your city.";
    if (!terms) nextErrors.terms = "Please accept the demo terms.";
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length === 0) {
      setSubmitted(true);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-xl border border-success-100 bg-success-50 p-6" role="status">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-success shadow-sm">
          <Check className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-navy">Account preview created</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-success-700">
          {name.trim()} is registered as a {role} in this demo. No account was created on a server.
          Add the Cognito environment values to enable real registration.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            href={role === "shelter" ? "/shelter" : role === "volunteer" ? "/volunteer" : "/donor"}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-700"
          >
            Open {role} dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-sm font-medium text-navy hover:bg-navy-50"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <fieldset>
        <legend className="field-label">I want to join as a</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {roleOptions.map((option) => {
            const active = role === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "cursor-pointer rounded-lg border p-3 transition",
                  active
                    ? "border-winter-500 bg-winter-50/70 ring-1 ring-winter-500"
                    : "border-navy-200 bg-white hover:border-navy-300",
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={active}
                  onChange={() => setRole(option.value)}
                  className="sr-only"
                />
                <option.icon className={cn("h-4 w-4", active ? "text-winter-600" : "text-ink-soft")} aria-hidden="true" />
                <span className="mt-2 block text-[13px] font-medium text-navy">{option.label}</span>
                <span className="block text-[11px] text-ink-soft">{option.hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="register-name" className="field-label">
          {role === "shelter" ? "Shelter name" : "Full name"}
        </label>
        <input
          id="register-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={role === "shelter" ? "Hope Haven Shelter" : "Jordan Wells"}
          className="field-input"
          aria-invalid={errors.name ? true : undefined}
        />
        {errors.name ? <p className="mt-1.5 text-xs text-danger-700">{errors.name}</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="register-email" className="field-label">
            Email address
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@organization.org"
            className="field-input"
            aria-invalid={errors.email ? true : undefined}
          />
          {errors.email ? <p className="mt-1.5 text-xs text-danger-700">{errors.email}</p> : null}
        </div>
        <div>
          <label htmlFor="register-city" className="field-label">
            City
          </label>
          <input
            id="register-city"
            type="text"
            autoComplete="address-level2"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            className="field-input"
            aria-invalid={errors.city ? true : undefined}
          />
          {errors.city ? <p className="mt-1.5 text-xs text-danger-700">{errors.city}</p> : null}
        </div>
      </div>

      <div>
        <label htmlFor="register-password" className="field-label">
          Create a password
        </label>
        <input
          id="register-password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 10 characters"
          className="field-input"
        />
        <p className="field-hint">Passwords will be managed by Amazon Cognito, not this form.</p>
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] leading-relaxed text-ink-muted">
          <input
            type="checkbox"
            checked={terms}
            onChange={(event) => setTerms(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-navy-300 text-winter-600 focus:ring-winter-500"
          />
          <span>
            I understand this is a demo environment with sample data, and that I will only handle
            records I am allowed to see.
          </span>
        </label>
        {errors.terms ? <p className="mt-1.5 text-xs text-danger-700">{errors.terms}</p> : null}
      </div>

      <PrimaryButton type="submit" fullWidth>
        Create account
      </PrimaryButton>

      <p className="text-center text-[12.5px] text-ink-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-winter-700 hover:text-winter-600">
          Sign in
        </Link>
      </p>
    </form>
  );
}
