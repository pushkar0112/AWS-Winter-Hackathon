import type { NavItem, Role } from "@/types";

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface RoleNavigation {
  role: Role;
  label: string;
  home: string;
  sections: NavSection[];
}

export const roleNavigation: Record<Role, RoleNavigation> = {
  admin: {
    role: "admin",
    label: "Relief administrator",
    home: "/admin",
    sections: [
      {
        title: "Operations",
        items: [
          { label: "Overview", href: "/admin", icon: "LayoutDashboard" },
          { label: "Donations", href: "/admin/donations", icon: "PackagePlus" },
          { label: "Inventory", href: "/admin/inventory", icon: "Boxes" },
          { label: "Shelters", href: "/admin/shelters", icon: "Home" },
          { label: "Requests", href: "/admin/requests", icon: "ClipboardList" },
          { label: "Volunteers", href: "/admin/volunteers", icon: "Users" },
          { label: "Deliveries", href: "/admin/deliveries", icon: "Truck" },
        ],
      },
      {
        title: "Intelligence",
        items: [
          { label: "AI Allocation", href: "/ai-allocation", icon: "Sparkles", badge: "Demo" },
          { label: "Impact Analytics", href: "/admin/analytics", icon: "BarChart3" },
        ],
      },
      {
        title: "Account",
        items: [
          { label: "Notifications", href: "/admin/notifications", icon: "Bell" },
          { label: "Settings", href: "/admin/settings", icon: "Settings" },
        ],
      },
    ],
  },
  donor: {
    role: "donor",
    label: "Donor",
    home: "/donor",
    sections: [
      {
        title: "My giving",
        items: [
          { label: "Donations", href: "/donor", icon: "HeartHandshake" },
          { label: "Donation history", href: "/donor#history", icon: "History" },
          { label: "Collection centers", href: "/donor#centers", icon: "MapPin" },
          { label: "Notifications", href: "/donor/notifications", icon: "Bell" },
        ],
      },
      {
        title: "Explore",
        items: [
          { label: "AI Allocation", href: "/ai-allocation", icon: "Sparkles", badge: "Demo" },
          { label: "Admin view", href: "/admin", icon: "LayoutDashboard" },
        ],
      },
    ],
  },
  volunteer: {
    role: "volunteer",
    label: "Volunteer",
    home: "/volunteer",
    sections: [
      {
        title: "My routes",
        items: [
          { label: "Available tasks", href: "/volunteer", icon: "Map" },
          { label: "My claimed tasks", href: "/volunteer#claimed", icon: "Route" },
          { label: "Pickup locations", href: "/volunteer#pickups", icon: "MapPin" },
          { label: "Notifications", href: "/volunteer/notifications", icon: "Bell" },
        ],
      },
      {
        title: "Explore",
        items: [
          { label: "AI Allocation", href: "/ai-allocation", icon: "Sparkles", badge: "Demo" },
          { label: "Admin view", href: "/admin", icon: "LayoutDashboard" },
        ],
      },
    ],
  },
  shelter: {
    role: "shelter",
    label: "Shelter coordinator",
    home: "/shelter",
    sections: [
      {
        title: "My shelter",
        items: [
          { label: "Shelter overview", href: "/shelter", icon: "Home" },
          { label: "Request supplies", href: "/shelter#request", icon: "ClipboardList" },
          { label: "Allocations", href: "/shelter#allocations", icon: "PackageCheck" },
          { label: "Notifications", href: "/shelter/notifications", icon: "Bell" },
        ],
      },
      {
        title: "Explore",
        items: [
          { label: "AI Allocation", href: "/ai-allocation", icon: "Sparkles", badge: "Demo" },
          { label: "Admin view", href: "/admin", icon: "LayoutDashboard" },
        ],
      },
    ],
  },
};

export function roleFromPathname(pathname: string): Role {
  if (pathname.startsWith("/donor")) return "donor";
  if (pathname.startsWith("/volunteer")) return "volunteer";
  if (pathname.startsWith("/shelter")) return "shelter";
  return "admin";
}

export function findNavItem(pathname: string, role: Role): NavItem | undefined {
  const basePath = pathname.split("#")[0] ?? pathname;
  const items = roleNavigation[role].sections.flatMap((section) => section.items);
  return items.find((item) => {
    const href = item.href.split("#")[0] ?? item.href;
    if (href === "/admin" || href === roleNavigation[role].home) return basePath === href;
    return basePath === href;
  });
}
