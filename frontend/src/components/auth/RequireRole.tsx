"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import { useAuth } from "@/components/auth/AuthProvider";
import { LoadingState } from "@/components/ui/LoadingState";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { canAccessPath, homeForRole, roleLabels } from "@/lib/auth/roles";
import { demoModeAllowed } from "@/lib/runtime";
import type { Role } from "@/types";

interface RequireRoleProps {
  /** The role this section belongs to. Omit to allow any signed-in role. */
  role?: Role;
  children: React.ReactNode;
}

function CenteredNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-6">
      <div className="w-full max-w-md rounded-xl border border-navy-100 bg-white p-6 text-center shadow-sm">
        {children}
      </div>
    </div>
  );
}

export function RequireRole({ role, children }: RequireRoleProps) {
  const { status, user, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const allowed = Boolean(user?.role && canAccessPath(user.role, pathname));

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (status === "authenticated" && user?.role && !allowed) {
      router.replace(homeForRole(user.role));
    }
  }, [status, user, allowed, pathname, router]);

  // Demo build without Cognito values: sample dashboards stay open locally.
  // A production build never reaches this branch without a deliberate opt-in.
  if (status === "demo") {
    if (!demoModeAllowed()) {
      return (
        <CenteredNotice>
          <p className="text-sm font-semibold text-navy">This build is not configured</p>
          <p className="mt-1 text-[12.5px] text-ink-muted">
            Sign-in and the API must be configured for a production build.
          </p>
        </CenteredNotice>
      );
    }
    return <>{children}</>;
  }

  if (status === "loading") {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6">
        <div className="w-full max-w-md">
          <LoadingState label="Checking your session" variant="panel" />
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <CenteredNotice>
        <p className="text-sm font-medium text-navy">Redirecting to sign in</p>
        <p className="mt-1 text-[12.5px] text-ink-muted">
          You need an account to open this dashboard.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(pathname)}`}
          className="mt-4 inline-flex text-[12.5px] font-medium text-winter-700 hover:text-winter-600"
        >
          Open the sign-in page
        </Link>
      </CenteredNotice>
    );
  }

  if (!user?.role) {
    return (
      <CenteredNotice>
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-accent-50 text-accent-600">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="mt-3 text-sm font-semibold text-navy">Your role is not assigned yet</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
          Your account exists, but a coordinator must add it to a Blanket Run group before you
          can open a dashboard.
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
      </CenteredNotice>
    );
  }

  if (!allowed) {
    return (
      <CenteredNotice>
        <p className="text-sm font-medium text-navy">
          {roleLabels[user.role]} accounts cannot open this page.
        </p>
        <p className="mt-1 text-[12.5px] text-ink-muted">Taking you to your own dashboard.</p>
        <Link
          href={homeForRole(user.role)}
          className="mt-4 inline-flex text-[12.5px] font-medium text-winter-700 hover:text-winter-600"
        >
          Open {roleLabels[user.role]} dashboard
        </Link>
      </CenteredNotice>
    );
  }

  // `role` is a second, explicit check for the section that renders this guard.
  if (role && user.role !== role) {
    return (
      <CenteredNotice>
        <p className="text-sm font-medium text-navy">
          {roleLabels[user.role]} accounts cannot open this page.
        </p>
        <Link
          href={homeForRole(user.role)}
          className="mt-4 inline-flex text-[12.5px] font-medium text-winter-700 hover:text-winter-600"
        >
          Open {roleLabels[user.role]} dashboard
        </Link>
      </CenteredNotice>
    );
  }

  return <>{children}</>;
}
