import type { Metadata } from "next";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const metadata: Metadata = {
  title: "AI allocation",
};

export default function AiAllocationLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole>
      <DashboardShell>{children}</DashboardShell>
    </RequireRole>
  );
}
