import type { Metadata } from "next";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const metadata: Metadata = {
  title: "Donor dashboard",
};

export default function DonorLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="donor">
      <DashboardShell>{children}</DashboardShell>
    </RequireRole>
  );
}
