import Link from "next/link";
import { Logo } from "@/components/layout/Logo";

const columns = [
  {
    title: "Platform",
    links: [
      { label: "Admin dashboard", href: "/admin" },
      { label: "Donor dashboard", href: "/donor" },
      { label: "Volunteer dashboard", href: "/volunteer" },
      { label: "Shelter dashboard", href: "/shelter" },
      { label: "AI allocation", href: "/ai-allocation" },
    ],
  },
  {
    title: "Program",
    links: [
      { label: "How it works", href: "/#how-it-works" },
      { label: "Impact", href: "/#impact" },
      { label: "Partner shelters", href: "/#roles" },
      { label: "Volunteer", href: "/register" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Create account", href: "/register" },
      { label: "Collection centers", href: "/donor#centers" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-navy-800 bg-navy-800 text-white">
      <div className="container-page grid gap-10 py-14 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo variant="dark" showTagline />
          <p className="mt-5 max-w-xs text-[13px] leading-relaxed text-white/55">
            Every blanket has a destination. Every delivery makes a difference.
          </p>
          <p className="mt-5 max-w-xs text-[11px] leading-relaxed text-white/35">
            Blanket Run is a demonstration build. All donor names, shelters and impact numbers
            on this site are sample data. No cloud resources are connected yet.
          </p>
        </div>

        {columns.map((column) => (
          <div key={column.title}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/40">
              {column.title}
            </p>
            <ul className="mt-4 space-y-2.5">
              {column.links.map((link) => (
                <li key={`${column.title}-${link.label}`}>
                  <Link
                    href={link.href}
                    className="text-[13px] text-white/65 transition-colors hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-[11.5px] text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Blanket Run. Winter relief coordination, built for communities.</p>
          <p>Next.js · AWS-ready architecture · Sample data</p>
        </div>
      </div>
    </footer>
  );
}
