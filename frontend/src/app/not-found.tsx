import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { buttonStyles } from "@/components/ui/PrimaryButton";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-navy-100 bg-white">
        <div className="container-page flex h-16 items-center">
          <Logo />
        </div>
      </header>
      <main className="container-page flex flex-1 flex-col items-center justify-center py-20 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-winter-50 text-winter-600">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-winter-600">
          404 · No destination
        </p>
        <h1 className="mt-2 max-w-lg text-[30px] font-semibold tracking-[-0.02em] text-navy">
          This page never reached a shelter.
        </h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
          The address may be wrong, or the page moved. Try the homepage or head to the dashboard.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link href="/" className={buttonStyles("primary", "md")}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to home
          </Link>
          <Link href="/admin" className={buttonStyles("secondary", "md")}>
            Open admin dashboard
          </Link>
        </div>
      </main>
    </div>
  );
}
