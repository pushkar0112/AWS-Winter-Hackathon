import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { RegisterForm } from "@/components/forms/RegisterForm";

export const metadata: Metadata = {
  title: "Create account",
};

export default function RegisterPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-navy-100 bg-white">
        <div className="container-page flex h-16 items-center justify-between">
          <Logo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-muted transition hover:text-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="container-page grid gap-10 py-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-16">
        <div className="max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-winter-600">
            Join the movement
          </p>
          <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.02em] text-navy">
            A warm coat is only useful when it reaches someone.
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-ink-muted">
            Create a donor, volunteer or shelter account. Registration takes about a minute.
          </p>

          <div className="mt-8 space-y-3">
            {[
              {
                title: "Donors",
                body: "Register items and follow them to the shelter that received them.",
              },
              {
                title: "Volunteers",
                body: "Claim delivery tasks near you and confirm each handover.",
              },
              {
                title: "Shelters",
                body: "Request stock by quantity and urgency, then confirm what arrives.",
              },
            ].map((item, index) => (
              <div key={item.title} className="flex gap-3 rounded-xl border border-navy-100 bg-white p-4">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy text-[11px] font-semibold text-white">
                  {index + 1}
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-navy">{item.title}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">{item.body}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-6 rounded-lg border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-accent-600">
            Registration uses Amazon Cognito when it is configured. Demo builds do not save the account.
          </p>
        </div>

        <div className="card-surface p-6 sm:p-8">
          <RegisterForm />
        </div>
      </main>
    </div>
  );
}
