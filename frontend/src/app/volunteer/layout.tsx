import type { Metadata } from "next";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const metadata: Metadata = {
  title: "Volunteer dashboard",
};

export default function VolunteerLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="volunteer">
      <DashboardShell>{children}</DashboardShell>
    </RequireRole>
  );
}
