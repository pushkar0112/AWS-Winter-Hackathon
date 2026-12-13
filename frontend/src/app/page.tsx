import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Cloud,
  HeartHandshake,
  MapPin,
  PackageCheck,
  Route,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { SiteNavbar } from "@/components/layout/SiteNavbar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { buttonStyles } from "@/components/ui/PrimaryButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/dashboard/ProgressBar";

const impactStats = [
  { label: "Items collected", value: "12,480", hint: "Blankets, jackets and sweaters" },
  { label: "Partner shelters", value: "34", hint: "Across the Chicago region" },
  { label: "Volunteer deliveries", value: "610", hint: "Completed this season" },
  { label: "Delivery confirmed", value: "96%", hint: "Signed off by shelters" },
];

const steps: Array<{ icon: LucideIcon; title: string; body: string }> = [
  {
    icon: HeartHandshake,
    title: "Donors register items",
    body: "A donor adds blankets, jackets or sweaters and picks a collection center. Photos help the team check condition.",
  },
  {
    icon: Warehouse,
    title: "Centers verify inventory",
    body: "Collection staff count, sort and reserve items. Live inventory shows what is ready to move.",
  },
  {
    icon: Sparkles,
    title: "Allocation is matched",
    body: "Requests are ranked by urgency and distance. Coordinators review each suggested match before dispatch.",
  },
  {
    icon: Truck,
    title: "Volunteers deliver",
    body: "A volunteer claims the route, picks up the items and confirms handover at the shelter.",
  },
];

const benefits: Array<{ icon: LucideIcon; title: string; body: string }> = [
  {
    icon: Boxes,
    title: "Inventory you can trust",
    body: "Every item is counted at intake. Available, reserved and distributed stock stay separate.",
  },
  {
    icon: ClipboardList,
    title: "Priority-based requests",
    body: "Shelters state quantity, deadline and urgency. Critical needs rise to the top of the queue.",
  },
  {
    icon: Route,
    title: "Routes that make sense",
    body: "Volunteers see pickup, destination, time window and distance before they claim a task.",
  },
  {
    icon: ShieldCheck,
    title: "Role-scoped access",
    body: "Shelters see only their own requests. Donors see only their donations. Admins see the full operation.",
  },
  {
    icon: BarChart3,
    title: "Impact you can report",
    body: "Track delivered items, shelter coverage and response times for boards and grant reporting.",
  },
  {
    icon: Cloud,
    title: "Built for AWS",
    body: "The interface is ready for API Gateway, DynamoDB and Bedrock. No credentials live in the browser.",
  },
];

const roles: Array<{
  icon: LucideIcon;
  title: string;
  body: string;
  points: string[];
  href: string;
  cta: string;
}> = [
  {
    icon: HeartHandshake,
    title: "For donors",
    body: "Give with a clear destination. Know when your items are collected and which shelter received them.",
    points: ["Register a donation in under a minute", "Track status from pickup to delivery", "See your collection center"],
    href: "/donor",
    cta: "Open donor dashboard",
  },
  {
    icon: Users,
    title: "For volunteers",
    body: "Pick a route that fits your evening. Every task shows the pickup point, shelter and time window.",
    points: ["Claim nearby delivery tasks", "See pickup and destination details", "Update delivery status on the go"],
    href: "/volunteer",
    cta: "Open volunteer dashboard",
  },
  {
    icon: Building2,
    title: "For shelters",
    body: "Request exactly what your residents need and confirm each delivery when it arrives.",
    points: ["Request blankets, jackets or sweaters", "Set quantity and urgency", "Track allocations and confirm receipt"],
    href: "/shelter",
    cta: "Open shelter dashboard",
  },
];

const heroRoutes = [
  { quantity: 48, item: "Blankets", shelter: "Hope Haven Shelter", score: 96, eta: "3 h", tone: "danger" as const, label: "Critical" },
  { quantity: 24, item: "Jackets", shelter: "Hope Haven Shelter", score: 92, eta: "2 h", tone: "warning" as const, label: "High" },
  { quantity: 20, item: "Blankets", shelter: "Lakeview Outreach", score: 84, eta: "5 h", tone: "info" as const, label: "Medium" },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SiteNavbar />

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-navy-100">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_420px_at_80%_-10%,rgba(71,125,168,0.14),transparent_65%)]"
            aria-hidden="true"
          />
          <div className="container-page relative grid items-center gap-12 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-navy-200 bg-white px-3 py-1 text-[11.5px] font-medium text-ink-muted shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-400" aria-hidden="true" />
                Winter relief coordination · 2026 season
              </span>

              <h1 className="mt-5 max-w-xl text-[38px] font-semibold leading-[1.08] tracking-[-0.03em] text-navy sm:text-[52px]">
                Every Blanket Deserves a{" "}
                <span className="relative whitespace-nowrap text-winter-600">
                  Destination.
                  <svg
                    className="absolute -bottom-2 left-0 h-2.5 w-full text-accent-300"
                    viewBox="0 0 200 10"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M2 7c48-5 100-6 196-2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>

              <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-ink-muted">
                Winter donations rarely fail because people do not give. They fail because items are
                stranded at the wrong center while a shelter two miles away runs out. Blanket Run
                connects donors, collection centers, volunteers and shelters in one shared operation.
              </p>

              <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
                <Link href="/register" className={buttonStyles("primary", "lg")}>
                  Join the Movement
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a href="#platform" className={buttonStyles("secondary", "lg")}>
                  Explore Platform
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12px] text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  Free for shelters and volunteers
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  Sample data in this demo
                </span>
              </div>
            </div>

            {/* Hero product panel */}
            <div className="relative lg:pl-4">
              <div className="rounded-xl2 border border-navy-100 bg-white p-4 shadow-lifted sm:p-5">
                <div className="flex items-center justify-between gap-3 border-b border-navy-100 pb-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                      Allocation board
                    </p>
                    <p className="mt-0.5 text-[15px] font-semibold text-navy">Tonight&apos;s suggested matches</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-winter-50 px-2 py-1 text-[10px] font-semibold text-winter-700 ring-1 ring-inset ring-winter-200">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Simulated
                  </span>
                </div>

                <ul className="divide-y divide-navy-100">
                  {heroRoutes.map((route) => (
                    <li key={route.shelter + route.item} className="flex items-center gap-3 py-3.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-navy-50 text-[11px] font-semibold text-navy">
                        {route.score}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-navy">
                          {route.quantity} {route.item}
                          <span className="text-ink-soft"> → </span>
                          {route.shelter}
                        </p>
                        <p className="text-[11px] text-ink-soft">Match score {route.score} · about {route.eta} by road</p>
                      </div>
                      <StatusBadge tone={route.tone}>{route.label}</StatusBadge>
                    </li>
                  ))}
                </ul>

                <div className="mt-2 rounded-lg border border-navy-100 bg-navy-50/60 p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span className="text-ink-muted">Regional blanket coverage</span>
                    <span className="text-navy">82%</span>
                  </div>
                  <ProgressBar value={82} label="Regional blanket coverage" tone="winter" className="mt-2" />
                  <p className="mt-2 text-[10.5px] text-ink-soft">
                    Below the 90% winter target. 128 blankets available at three hubs.
                  </p>
                </div>
              </div>

              <div className="mt-3 hidden items-center gap-3 rounded-xl border border-navy-100 bg-white px-4 py-3 shadow-card xl:flex">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-success-50 text-success-700">
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-success-700">
                    Delivery confirmed
                  </p>
                  <p className="truncate text-[12px] text-ink-muted">
                    Hope Haven Shelter · 15 blankets · 15:42 · Jordan W.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                  Sample data
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Impact strip */}
        <section id="impact" className="border-b border-navy-100 bg-white">
          <div className="container-page py-10">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Impact at a glance
              </h2>
              <p className="text-[11px] text-ink-soft">
                Sample data · illustrative figures for this demo
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-6 md:grid-cols-4 md:gap-8">
              {impactStats.map((stat) => (
                <div key={stat.label} className="border-l-2 border-winter-200 pl-4">
                  <dd className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-navy">
                    {stat.value}
                  </dd>
                  <dt className="mt-1.5 text-[13px] font-medium text-navy">{stat.label}</dt>
                  <p className="mt-0.5 text-[11.5px] text-ink-soft">{stat.hint}</p>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="container-page py-16 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-winter-600">
              How it works
            </p>
            <h2 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.02em] text-navy sm:text-[36px]">
              From a spare coat to a warm bed, in four steps.
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-ink-muted">
              One chain of custody. Every handover is visible to the people who need to see it.
            </p>
          </div>

          <ol className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {steps.map((step, index) => (
              <li key={step.title} className="card-surface relative flex flex-col p-5">
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-navy text-white">
                    <step.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-navy-200">0{index + 1}</span>
                </div>
                <h3 className="mt-4 text-[15px] font-semibold text-navy">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Platform benefits */}
        <section id="platform" className="border-y border-navy-100 bg-white py-16 lg:py-20">
          <div className="container-page grid gap-10 lg:grid-cols-[0.85fr_1.15fr]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-winter-600">
                The platform
              </p>
              <h2 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.02em] text-navy sm:text-[36px]">
                Coordination, not another spreadsheet.
              </h2>
              <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-ink-muted">
                Blanket Run replaces group chats and paper logs with one operating picture: what you
                have, who needs it, and who is moving it.
              </p>
              <div className="mt-6 rounded-xl border border-navy-100 bg-canvas p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-soft">
                  This demo includes
                </p>
                <ul className="mt-2.5 space-y-2">
                  {["Full admin dashboard for the season", "Role-specific donor, volunteer and shelter views", "A simulated AI allocation review"].map(
                    (item) => (
                      <li key={item} className="flex gap-2 text-[13px] text-ink-muted">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                        {item}
                      </li>
                    ),
                  )}
                </ul>
              </div>
            </div>

            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {benefits.map((benefit) => (
                <div key={benefit.title} className="flex gap-3.5">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-winter-50 text-winter-600">
                    <benefit.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[14px] font-semibold text-navy">{benefit.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">{benefit.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AI allocation feature */}
        <section className="container-page py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-winter-200 bg-winter-50 px-3 py-1 text-[11px] font-medium text-winter-700">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                AI allocation · preview
              </span>
              <h2 className="mt-4 text-[30px] font-semibold leading-tight tracking-[-0.02em] text-navy sm:text-[36px]">
                Matches with reasoning you can check.
              </h2>
              <p className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-ink-muted">
                The allocation view ranks shelter requests against available stock by urgency,
                distance and quantity. Each suggestion explains itself. A coordinator approves or
                rejects every match before dispatch.
              </p>
              <p className="mt-3 max-w-lg rounded-lg border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-accent-600">
                Important: the model is not connected in this build. Recommendations are simulated
                and labelled. Amazon Bedrock integration comes next.
              </p>
              <Link
                href="/ai-allocation"
                className="mt-6 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-winter-700 hover:text-winter-600"
              >
                Open the allocation review
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-xl2 border border-navy-100 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between border-b border-navy-100 pb-3">
                <p className="text-[13px] font-semibold text-navy">REC-301 · 96 match</p>
                <StatusBadge tone="danger">Critical</StatusBadge>
              </div>
              <p className="mt-4 text-[15px] font-semibold text-navy">48 blankets to Hope Haven Shelter</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-muted">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Lincoln Park Collection Hub · 5.6 km · about 3 h
              </p>
              <ul className="mt-4 space-y-2 rounded-lg border border-navy-100 bg-navy-50/50 p-3.5">
                {[
                  "Covers the full open request of 48 blankets.",
                  "Shelter is at 98% occupancy with a cold weather advisory tonight.",
                  "Dispatch time is under 4 hours with 2 available volunteers.",
                ].map((reason) => (
                  <li key={reason} className="flex gap-2 text-[12px] leading-relaxed text-ink-muted">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                    {reason}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex gap-2">
                <span className={buttonStyles("primary", "sm", true)}>Approve match</span>
                <span className={buttonStyles("secondary", "sm")}>Reject</span>
              </div>
              <p className="mt-2.5 text-[10.5px] text-ink-soft">
                Preview only. Actions work inside the admin demo.
              </p>
            </div>
          </div>
        </section>

        {/* Roles */}
        <section id="roles" className="border-y border-navy-100 bg-white py-16 lg:py-20">
          <div className="container-page">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-winter-600">
                One operation, four roles
              </p>
              <h2 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.02em] text-navy sm:text-[36px]">
                Everyone sees the part they can act on.
              </h2>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {roles.map((role) => (
                <article key={role.title} className="card-surface flex flex-col p-6">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-navy-50 text-navy">
                    <role.icon className="h-[19px] w-[19px]" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-[17px] font-semibold text-navy">{role.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{role.body}</p>
                  <ul className="mt-4 space-y-2">
                    {role.points.map((point) => (
                      <li key={point} className="flex gap-2 text-[12.5px] text-ink-muted">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={role.href}
                    className="mt-5 inline-flex items-center gap-1.5 border-t border-navy-100 pt-4 text-[12.5px] font-medium text-winter-700 hover:text-winter-600"
                  >
                    {role.cta}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>

            <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-navy-100 bg-canvas px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-[13px] text-ink-muted">
                <span className="font-medium text-navy">Administrators</span> oversee the whole
                operation: inventory, requests, volunteers, deliveries and analytics.
              </p>
              <Link href="/admin" className={buttonStyles("secondary", "sm")}>
                Open admin dashboard
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="container-page py-14">
          <div className="relative overflow-hidden rounded-xl2 bg-navy-800 px-6 py-10 sm:px-10 lg:flex lg:items-center lg:justify-between lg:gap-10">
            <div
              className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-winter-500/20 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative max-w-xl">
              <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[30px]">
                This winter, make sure nothing sits in a box.
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-white/60">
                Start a donation, open a shelter request, or claim your first delivery route.
              </p>
            </div>
            <div className="relative mt-6 flex flex-col gap-2.5 sm:flex-row lg:mt-0">
              <Link href="/register" className={buttonStyles("accent", "md")}>
                Join the Movement
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className={buttonStyles(
                  "secondary",
                  "md",
                  false,
                  "border-white/20 bg-transparent text-white hover:border-white/40 hover:bg-white/10",
                )}
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
