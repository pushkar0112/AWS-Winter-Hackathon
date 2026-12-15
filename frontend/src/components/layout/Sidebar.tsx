"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  HeartHandshake,
  History,
  Home,
  LayoutDashboard,
  Map,
  MapPin,
  PackageCheck,
  PackagePlus,
  Route,
  Settings,
  Sparkles,
  Truck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { useAuth } from "@/components/auth/AuthProvider";
import { roleNavigation } from "@/lib/navigation";
import { demoAdmin, demoDonor, demoShelter, demoVolunteer } from "@/data/demo";
import { cn, initials } from "@/lib/format";
import type { DemoUser, Role } from "@/types";

const icons: Record<string, LucideIcon> = {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  HeartHandshake,
  History,
  Home,
  LayoutDashboard,
  Map,
  MapPin,
  PackageCheck,
  PackagePlus,
  Route,
  Settings,
  Sparkles,
  Truck,
  Users,
};

const users: Record<Role, DemoUser> = {
  admin: demoAdmin,
  donor: demoDonor,
  volunteer: demoVolunteer,
  shelter: demoShelter,
};

interface SidebarProps {
  role: Role;
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ role, open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const navigation = roleNavigation[role];
  const { status, user: signedInUser } = useAuth();
  const displayName =
    status === "authenticated" && signedInUser ? signedInUser.name : users[role].name;

  const isActive = (href: string) => {
    const [path] = href.split("#");
    if (!path) return false;
    if (path === navigation.home) return pathname === path;
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-navy-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col bg-navy-800 text-white transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label={`${navigation.label} navigation`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Logo variant="dark" href={navigation.home} showTagline />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-white/70 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Main">
          {navigation.sections.map((section) => (
            <div key={section.title} className="mb-6 last:mb-0">
              <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
                {section.title}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = icons[item.icon] ?? LayoutDashboard;
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                          active
                            ? "bg-white/[0.09] text-white"
                            : "text-white/65 hover:bg-white/[0.05] hover:text-white",
                        )}
                      >
                        {active ? (
                          <span
                            className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent-400"
                            aria-hidden="true"
                          />
                        ) : null}
                        <Icon
                          className={cn("h-[17px] w-[17px]", active ? "text-white" : "text-white/45")}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                        {item.badge ? (
                          <span className="ml-auto rounded bg-accent-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-300">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="rounded-lg bg-white/[0.06] p-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-winter-500/25 text-[11px] font-semibold text-white">
                {initials(displayName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-white">{displayName}</p>
                <p className="truncate text-[11px] text-white/45">{navigation.label}</p>
              </div>
            </div>
            <p className="mt-3 border-t border-white/10 pt-2.5 text-[10px] leading-relaxed text-white/35">
              {status === "authenticated"
                ? "Signed in with Amazon Cognito."
                : "Demo workspace. Sample data only."}
            </p>
          </div>
          <Link
            href="/"
            className="mt-2 flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12px] font-medium text-white/50 transition hover:bg-white/[0.05] hover:text-white/80"
          >
            Back to public site
          </Link>
        </div>
      </aside>
    </>
  );
}
