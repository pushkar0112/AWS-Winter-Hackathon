import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { RuntimeConfigGuard } from "@/components/system/RuntimeConfigGuard";

export const metadata: Metadata = {
  title: {
    default: "Blanket Run — Winter Relief Coordination",
    template: "%s · Blanket Run",
  },
  description:
    "Blanket Run connects donors, collection centers, volunteers and shelters so winter donations reach the people who need them.",
};

export const viewport: Viewport = {
  themeColor: "#142B45",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <AuthProvider>
          <RuntimeConfigGuard>{children}</RuntimeConfigGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
