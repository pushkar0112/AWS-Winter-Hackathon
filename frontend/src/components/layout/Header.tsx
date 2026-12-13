"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, FlaskConical, LogOut, Menu, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { findNavItem, roleFromPathname, roleNavigation } from "@/lib/navigation";
import { roleLabels } from "@/lib/auth/roles";
import { cn, initials } from "@/lib/format";
import { demoAdmin, demoDonor, demoShelter, demoVolunteer } from "@/data/demo";
import type { DemoUser, Role } from "@/types";

const users: Record<Role, DemoUser> = {
  admin: demoAdmin,
  donor: demoDonor,
  volunteer: demoVolunteer,
  shelter: demoShelter,
};

const roleOrder: Role[] = ["admin", "donor", "volunteer", "shelter"];

interface HeaderProps {
  onOpenSidebar: () => void;
}

export function Header({ onOpenSidebar }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, user, signOut } = useAuth();
  const pathRole = roleFromPathname(pathname);
  const current = findNavItem(pathname, pathRole);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const signedIn = status === "authenticated" && Boolean(user);
  const role = signedIn && user?.role ? user.role : pathRole;
  const displayName = signedIn && user ? user.name : users[pathRole].name;
  const displayRole = signedIn
    ? user?.role
      ? roleLabels[user.role]
      : "Role not assigned"
    : roleNavigation[pathRole].label;
  const demoMode = status === "demo";

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  const handleSignOut = async () => {
    await signOut();
    setMenuOpen(false);
    router.replace("/login");
  };

  return (
    <header className="sticky top-0 z-20 border-b border-navy-100 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-lg border border-navy-200 p-2 text-navy hover:bg-navy-50 focus-visible:ring-2 focus-visible:ring-winter-500 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-ink-soft">
            <span className="hidden sm:inline">Workspace</span>
            <span className="hidden sm:inline text-navy-300">/</span>
            <span className="truncate font-medium text-ink-muted">{displayRole}</span>
          </div>
          <p className="truncate text-sm font-semibold text-navy">{current?.label ?? "Dashboard"}</p>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {demoMode ? (
            <span className="hidden items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 px-2.5 py-1 text-[11px] font-medium text-accent-600 md:inline-flex">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Sample data
            </span>
          ) : null}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-lg border border-navy-100 bg-white py-1 pl-1 pr-2 transition hover:border-navy-200 hover:bg-navy-50 focus-visible:ring-2 focus-visible:ring-winter-500"
            >
              <span className="grid h-8 w-8 place-items-center rounded-md bg-navy text-[11px] font-semibold text-white">
                {initials(displayName)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-[12.5px] font-medium leading-tight text-navy">
                  {displayName}
                </span>
                <span className="block text-[10.5px] leading-tight text-ink-soft">
                  {displayRole}
                </span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 animate-fade-in rounded-xl border border-navy-100 bg-white p-1.5 shadow-lifted"
              >
                {signedIn ? (
                  <>
                    <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                      Signed in with Amazon Cognito
                    </p>
                    <div className="px-2.5 pb-2">
                      <p className="truncate text-[13px] font-medium text-navy">{user?.name}</p>
                      <p className="truncate text-[11px] text-ink-soft">{user?.email}</p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        void handleSignOut();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-ink-muted transition hover:bg-navy-50 hover:text-navy"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                      Demo dashboards
                    </p>
                    {roleOrder.map((item) => (
                      <Link
                        key={item}
                        href={roleNavigation[item].home}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-navy transition hover:bg-navy-50"
                      >
                        <span className="flex flex-col">
                          <span className="font-medium">{roleNavigation[item].label}</span>
                          <span className="text-[11px] text-ink-soft">{users[item].name}</span>
                        </span>
                        {item === pathRole ? (
                          <Check className="h-4 w-4 text-success" aria-hidden="true" />
                        ) : null}
                      </Link>
                    ))}
                    <div className="mt-1 border-t border-navy-100 pt-1.5">
                      <Link
                        href="/login"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-ink-muted hover:bg-navy-50 hover:text-navy"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Sign in
                      </Link>
                      <p className={cn("px-2.5 py-1.5 text-[10.5px] leading-snug text-ink-soft")}>
                        Demo mode. Add the Cognito environment values to require sign-in.
                      </p>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
