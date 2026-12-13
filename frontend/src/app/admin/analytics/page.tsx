"use client";

import { CheckCircle2, Clock, Gauge, ShieldCheck, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DonationTrendChart } from "@/components/dashboard/DonationTrendChart";
import { ProgressBar } from "@/components/dashboard/ProgressBar";
import { LoadingState } from "@/components/ui/LoadingState";
import { useMockQuery } from "@/hooks/useMockQuery";
import { channelSplit, getDonationTrend, getRegionalPerformance } from "@/services/analytics";
import { listDonations } from "@/services/donations";
import { formatNumber } from "@/lib/format";

export default function AdminAnalyticsPage() {
  const query = useMockQuery(async () => {
    const [trend, regions, donations] = await Promise.all([
      getDonationTrend(),
      getRegionalPerformance(),
      listDonations(),
    ]);
    return { trend, regions, donations };
  });

  const data = query.data;

  return (
    <>
      <PageHeader
        eyebrow="Intelligence"
        title="Impact analytics"
        description="Season performance for boards, partners and grant reporting. Figures below are sample data."
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <DashboardCard
          label="Items delivered"
          value={query.status === "loading" || !data ? "—" : formatNumber(data.donations.filter((item) => item.status === "delivered").reduce((sum, item) => sum + item.quantity, 0))}
          icon={CheckCircle2}
          hint="Confirmed by shelters"
          trend={{ direction: "up", value: "+12%" }}
          accent="success"
          isLoading={query.status === "loading"}
        />
        <DashboardCard label="Shelter coverage" value="91%" icon={Gauge} hint="Requests met on time" trend={{ direction: "up", value: "+4 pts" }} accent="winter" isLoading={query.status === "loading"} />
        <DashboardCard label="Average response" value="4.8 h" icon={Clock} hint="Request to handover" trend={{ direction: "down", value: "-0.6 h" }} accent="accent" isLoading={query.status === "loading"} />
        <DashboardCard label="Confirmed handovers" value="96%" icon={ShieldCheck} hint="Signed off by staff" accent="navy" isLoading={query.status === "loading"} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <SectionCard title="Donation volume by item" description="Monthly intake, May to December 2026.">
          {query.status === "loading" || !data ? (
            <LoadingState label="Loading donation trend" />
          ) : (
            <DonationTrendChart data={data.trend} />
          )}
        </SectionCard>

        <SectionCard title="Donation channels" description="Share of items received by source.">
          {query.status === "loading" ? (
            <LoadingState label="Loading channels" />
          ) : (
            <ul className="space-y-4">
              {channelSplit.map((channel) => (
                <li key={channel.label}>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-ink-muted">{channel.label}</span>
                    <span className="font-semibold text-navy">{channel.value}%</span>
                  </div>
                  <ProgressBar
                    value={channel.value}
                    label={`${channel.label} share`}
                    tone={channel.value > 40 ? "winter" : channel.value > 24 ? "accent" : "success"}
                    className="mt-1.5"
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 rounded-lg border border-navy-100 bg-navy-50/60 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy">
              <TrendingUp className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              Season note
            </p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
              Corporate drives doubled from November to December. Blanket stock still trails demand
              in the Chicago West region by roughly 60 units.
            </p>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Regional performance"
        description="Delivered items, coverage against requests and average handover time."
        bodyClassName="p-0"
      >
        {query.status === "loading" || !data ? (
          <div className="p-5">
            <LoadingState variant="table" label="Loading regions" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <caption className="sr-only">Regional performance</caption>
              <thead>
                <tr>
                  <th scope="col" className="table-head px-5 py-3 font-semibold">Region</th>
                  <th scope="col" className="table-head px-5 py-3 text-right font-semibold">Delivered</th>
                  <th scope="col" className="table-head px-5 py-3 font-semibold">Request coverage</th>
                  <th scope="col" className="table-head px-5 py-3 text-right font-semibold">Avg. handover</th>
                </tr>
              </thead>
              <tbody>
                {data.regions.map((region) => (
                  <tr key={region.name} className="border-t border-navy-100/80">
                    <td className="px-5 py-3.5 font-medium text-navy">{region.name}</td>
                    <td className="px-5 py-3.5 text-right text-ink-muted">{formatNumber(region.delivered)}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <ProgressBar
                          value={region.coverage}
                          tone={region.coverage >= 90 ? "success" : region.coverage >= 85 ? "winter" : "accent"}
                          label={`${region.name} coverage`}
                          className="w-28"
                        />
                        <span className="text-[12px] font-medium text-navy">{region.coverage}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right text-ink-muted">{region.averageHours} h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <p className="text-[11.5px] text-ink-soft">
        Sample impact data. Connect Amazon QuickSight or a reporting API for live numbers.
      </p>
    </>
  );
}
