import type { StaffPermission } from "@/lib/roles";

export type AdminNavigationItem = {
  label: string;
  to: string;
  permission?: StaffPermission;
};

/** One source of truth for the Admin sidebar and the pinned Account links. */
export const adminNavigation: AdminNavigationItem[] = [
  { label: "Overview", to: "/admin" },
  {
    label: "Properties",
    to: "/admin/properties",
    permission: "properties.read",
  },
  {
    label: "Property submissions",
    to: "/admin/property-submissions",
    permission: "owners.read",
  },
  { label: "Hosts", to: "/admin/hosts", permission: "owners.read" },
  { label: "Guests", to: "/admin/guests", permission: "guests.read" },
  { label: "Bookings", to: "/admin/bookings", permission: "bookings.read" },
  { label: "Payments", to: "/admin/payments", permission: "payments.read" },
  { label: "Refunds", to: "/admin/refunds", permission: "refunds.initiate" },
  { label: "Payouts", to: "/admin/payouts", permission: "payouts.manage" },
  {
    label: "Reconciliation",
    to: "/admin/reconciliation",
    permission: "payments.read",
  },
  { label: "Staff", to: "/admin/staff", permission: "staff.manage" },
  { label: "Roles", to: "/admin/roles", permission: "roles.manage" },
  { label: "Support", to: "/admin/support", permission: "support.manage" },
  { label: "Content", to: "/admin/content", permission: "content.manage" },
  { label: "Reports", to: "/admin/reports", permission: "reports.export" },
  { label: "Audit log", to: "/admin/audit-logs", permission: "audit.read" },
  { label: "Settings", to: "/admin/settings", permission: "settings.manage" },
  { label: "Service cities", to: "/admin/service-cities", permission: "settings.manage" },
  { label: "Stay Types", to: "/admin/stay-types", permission: "settings.manage" },
  { label: "Mail templates", to: "/admin/mail-templates", permission: "properties.review" },
  { label: "Coupons", to: "/admin/coupons" },
  {
    label: "System health",
    to: "/admin/system-health",
    permission: "system.emergency_control",
  },
];
