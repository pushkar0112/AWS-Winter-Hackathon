"use client";

import { useState } from "react";
import { Check, Cloud, Lock, Save, UserCog } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Toggle } from "@/components/ui/Toggle";
import { StatusBadge } from "@/components/ui/StatusBadge";

const AWS_SERVICES = [
  { name: "Amazon Cognito", purpose: "Sign-in and role claims", status: "Planned" },
  { name: "API Gateway + Lambda", purpose: "Python service endpoints", status: "Planned" },
  { name: "Amazon DynamoDB", purpose: "Donations, requests, inventory", status: "Planned" },
  { name: "Amazon S3", purpose: "Donation photographs", status: "Planned" },
  { name: "Amazon Bedrock", purpose: "Allocation recommendations", status: "Planned" },
  { name: "Amazon SNS", purpose: "Delivery and request alerts", status: "Planned" },
  { name: "AWS Amplify", purpose: "Hosting and CI/CD", status: "Planned" },
];

const permissions = [
  { role: "Administrator", scope: "All donations, requests, inventory, volunteers, deliveries", edit: "Full access" },
  { role: "Donor", scope: "Own donations and public collection centers", edit: "Create and view own" },
  { role: "Volunteer", scope: "Open tasks and tasks claimed by the volunteer", edit: "Claim and update own" },
  { role: "Shelter coordinator", scope: "Own shelter profile, requests and allocations", edit: "Create and confirm own" },
];

export default function AdminSettingsPage() {
  const [notifications, setNotifications] = useState({
    critical: true,
    daily: true,
    weekly: false,
    volunteer: true,
  });
  const [orgName, setOrgName] = useState("Blanket Run Relief Network");
  const [contactEmail, setContactEmail] = useState("operations@blanketrun.demo");
  const [region, setRegion] = useState("Chicago metro, IL");
  const [saved, setSaved] = useState(false);

  const update = (key: keyof typeof notifications) => (value: boolean) => {
    setNotifications((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Organization profile, alert preferences, access rules and integration status."
      />

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <SectionCard title="Organization profile" description="Shown on request confirmations and delivery receipts.">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                setSaved(true);
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="org-name" className="field-label">
                    Organization name
                  </label>
                  <input
                    id="org-name"
                    value={orgName}
                    onChange={(event) => {
                      setOrgName(event.target.value);
                      setSaved(false);
                    }}
                    className="field-input"
                  />
                </div>
                <div>
                  <label htmlFor="org-region" className="field-label">
                    Service region
                  </label>
                  <input
                    id="org-region"
                    value={region}
                    onChange={(event) => {
                      setRegion(event.target.value);
                      setSaved(false);
                    }}
                    className="field-input"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="org-email" className="field-label">
                  Operations email
                </label>
                <input
                  id="org-email"
                  type="email"
                  value={contactEmail}
                  onChange={(event) => {
                    setContactEmail(event.target.value);
                    setSaved(false);
                  }}
                  className="field-input"
                />
                <p className="field-hint">Used for SNS delivery summaries in a later phase.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <PrimaryButton type="submit" icon={<Save className="h-4 w-4" aria-hidden="true" />}>
                  Save changes
                </PrimaryButton>
                {saved ? (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-success-700" role="status">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Saved in this demo session
                  </span>
                ) : (
                  <span className="text-[11.5px] text-ink-soft">Changes stay in this browser session.</span>
                )}
              </div>
            </form>
          </SectionCard>

          <SectionCard title="Notifications" description="Choose which alerts the operations team receives.">
            <ul className="divide-y divide-navy-100">
              {[
                { key: "critical" as const, title: "Critical shelter requests", body: "Send an alert when a shelter marks a need critical." },
                { key: "daily" as const, title: "Daily delivery summary", body: "One email each evening with routes and open handovers." },
                { key: "weekly" as const, title: "Weekly impact report", body: "Delivered items, coverage and gaps by region." },
                { key: "volunteer" as const, title: "Volunteer shortages", body: "Alert when a critical request has no claimed route for 6 hours." },
              ].map((item) => (
                <li key={item.key} className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-[13px] font-medium text-navy">{item.title}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-muted">{item.body}</p>
                  </div>
                  <Toggle
                    checked={notifications[item.key]}
                    onChange={update(item.key)}
                    label={item.title}
                  />
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard
            title="Roles and access"
            description="Row-level scope this platform must enforce at the API layer."
            icon={<UserCog className="h-4 w-4" aria-hidden="true" />}
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-navy-100">
              {permissions.map((item) => (
                <li key={item.role} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12.5px] font-semibold text-navy">{item.role}</p>
                    <StatusBadge tone="info">{item.edit}</StatusBadge>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-ink-muted">{item.scope}</p>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard
            title="Integrations"
            description="No cloud resource is connected in this phase."
            icon={<Cloud className="h-4 w-4" aria-hidden="true" />}
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-navy-100">
              {AWS_SERVICES.map((service) => (
                <li key={service.name} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <div>
                    <p className="text-[12.5px] font-medium text-navy">{service.name}</p>
                    <p className="text-[11px] text-ink-soft">{service.purpose}</p>
                  </div>
                  <StatusBadge tone="neutral">{service.status}</StatusBadge>
                </li>
              ))}
            </ul>
            <div className="flex items-start gap-2 border-t border-navy-100 bg-navy-50/50 px-5 py-3 text-[11px] leading-relaxed text-ink-muted">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
              <p>
                Credentials never belong in the frontend. The browser will only call authenticated
                API Gateway routes.
              </p>
            </div>
          </SectionCard>
        </div>
      </div>
    </>
  );
}
