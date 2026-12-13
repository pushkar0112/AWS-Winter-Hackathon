"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { buttonStyles } from "@/components/ui/PrimaryButton";
import { cn } from "@/lib/format";

const links = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Platform", href: "#platform" },
  { label: "Impact", href: "#impact" },
  { label: "For shelters", href: "#roles" },
];

export function SiteNavbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-100/80 bg-canvas/90 backdrop-blur">
      <div className="container-page flex h-[68px] items-center justify-between gap-4">
        <Logo showTagline />

        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[13.5px] font-medium text-ink-muted transition-colors hover:text-navy"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className={buttonStyles("ghost", "sm")}>
            Sign in
          </Link>
          <Link href="/register" className={buttonStyles("primary", "sm")}>
            Join the Movement
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="rounded-lg border border-navy-200 p-2 text-navy md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <div
        id="mobile-nav"
        className={cn("border-t border-navy-100 bg-white md:hidden", open ? "block" : "hidden")}
      >
        <nav className="container-page flex flex-col gap-1 py-4" aria-label="Mobile">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-navy-50 hover:text-navy"
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-navy-100 pt-3">
            <Link href="/login" className={buttonStyles("secondary", "md", true)}>
              Sign in
            </Link>
            <Link href="/register" className={buttonStyles("primary", "md", true)}>
              Join the Movement
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
