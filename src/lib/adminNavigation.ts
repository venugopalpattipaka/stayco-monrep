import type { StaffPermission } from "@/lib/roles";
import {
  Activity,
  Banknote,
  BarChart3,
  Building2,
  CalendarCheck2,
  Clock,
  CreditCard,
  FileText,
  FolderKanban,
  Headphones,
  History,
  Home,
  LayoutDashboard,
  Mail,
  MapPin,
  RotateCcw,
  Scale,
  Settings,
  Shield,
  Ticket,
  UserCheck,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

export type AdminSection =
  | "Overview"
  | "Inventory & Bookings"
  | "Finance & Revenue"
  | "People & Support"
  | "System & Config";

export type AdminNavigationItem = {
  label: string;
  to: string;
  permission?: StaffPermission;
  icon: LucideIcon;
  section: AdminSection;
  badge?: string;
};

/** One source of truth for the Admin sidebar and pinned account links. */
export const adminNavigation: AdminNavigationItem[] = [
  {
    label: "Overview",
    to: "/admin",
    icon: LayoutDashboard,
    section: "Overview",
  },
  {
    label: "Properties",
    to: "/admin/properties",
    permission: "properties.read",
    icon: Building2,
    section: "Inventory & Bookings",
  },
  {
    label: "Property submissions",
    to: "/admin/property-submissions",
    permission: "owners.read",
    icon: FileText,
    section: "Inventory & Bookings",
  },
  {
    label: "Bookings",
    to: "/admin/bookings",
    permission: "bookings.read",
    icon: CalendarCheck2,
    section: "Inventory & Bookings",
  },
  {
    label: "Hosts",
    to: "/admin/hosts",
    permission: "owners.read",
    icon: Users,
    section: "Inventory & Bookings",
  },
  {
    label: "Guests",
    to: "/admin/guests",
    permission: "guests.read",
    icon: UserCheck,
    section: "Inventory & Bookings",
  },
  {
    label: "Payments",
    to: "/admin/payments",
    permission: "payments.read",
    icon: CreditCard,
    section: "Finance & Revenue",
  },
  {
    label: "Refunds",
    to: "/admin/refunds",
    permission: "refunds.initiate",
    icon: RotateCcw,
    section: "Finance & Revenue",
  },
  {
    label: "Payouts",
    to: "/admin/payouts",
    permission: "payouts.manage",
    icon: Banknote,
    section: "Finance & Revenue",
  },
  {
    label: "Reconciliation",
    to: "/admin/reconciliation",
    permission: "payments.read",
    icon: Scale,
    section: "Finance & Revenue",
  },
  {
    label: "Subscriptions",
    to: "/admin/subscriptions",
    permission: "payments.read",
    icon: CreditCard,
    section: "Finance & Revenue",
  },
  {
    label: "Trial Queue",
    to: "/admin/trials",
    permission: "owners.read",
    icon: Clock,
    section: "Finance & Revenue",
  },
  {
    label: "Coupons",
    to: "/admin/coupons",
    icon: Ticket,
    section: "Finance & Revenue",
  },
  {
    label: "Support",
    to: "/admin/support",
    permission: "support.manage",
    icon: Headphones,
    section: "People & Support",
  },
  {
    label: "Staff",
    to: "/admin/staff",
    permission: "staff.manage",
    icon: UserCog,
    section: "People & Support",
  },
  {
    label: "Roles",
    to: "/admin/roles",
    permission: "roles.manage",
    icon: Shield,
    section: "People & Support",
  },
  {
    label: "Service cities",
    to: "/admin/service-cities",
    permission: "settings.manage",
    icon: MapPin,
    section: "System & Config",
  },
  {
    label: "Stay Types",
    to: "/admin/stay-types",
    permission: "settings.manage",
    icon: Home,
    section: "System & Config",
  },
  {
    label: "Mail templates",
    to: "/admin/mail-templates",
    permission: "properties.review",
    icon: Mail,
    section: "System & Config",
  },
  {
    label: "Content",
    to: "/admin/content",
    permission: "content.manage",
    icon: FolderKanban,
    section: "System & Config",
  },
  {
    label: "Reports",
    to: "/admin/reports",
    permission: "reports.export",
    icon: BarChart3,
    section: "System & Config",
  },
  {
    label: "Audit log",
    to: "/admin/audit-logs",
    permission: "audit.read",
    icon: History,
    section: "System & Config",
  },
  {
    label: "Settings",
    to: "/admin/settings",
    permission: "settings.manage",
    icon: Settings,
    section: "System & Config",
  },
  {
    label: "System health",
    to: "/admin/system-health",
    permission: "system.emergency_control",
    icon: Activity,
    section: "System & Config",
  },
];
