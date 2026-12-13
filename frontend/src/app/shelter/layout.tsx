import type { Metadata } from "next";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const metadata: Metadata = {
  title: "Shelter dashboard",
};

export default function ShelterLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="shelter">
      <DashboardShell>{children}</DashboardShell>
    </RequireRole>
  );
}
