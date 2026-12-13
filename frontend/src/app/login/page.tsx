import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { LoginForm } from "@/components/forms/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy-800 p-10 lg:flex xl:p-14">
        <div
          className="pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-winter-500/20 blur-3xl"
          aria-hidden="true"
        />
        <Logo variant="dark" showTagline />

        <div className="relative max-w-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-300">
            Winter relief coordination
          </p>
          <h2 className="mt-3 text-[30px] font-semibold leading-tight tracking-[-0.02em] text-white">
            Every blanket has a destination.
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-white/55">
            One workspace for donors, collection centers, volunteers, shelters and the coordinators
            who connect them.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              "Role-scoped dashboards",
              "Live inventory and request tracking",
              "Simulated allocation review",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-[13px] text-white/70">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11px] leading-relaxed text-white/35">
          Sign-in uses Amazon Cognito when it is configured. Demo builds show sample data.
        </p>
      </aside>

      <div className="flex flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-muted transition hover:text-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8">
          <div className="w-full max-w-md">
            <LoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}
