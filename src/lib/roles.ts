import type { CustomStaffRole, StaffRole, UserRole } from "@/types/firestore";

export type StaffPermission =
  | "properties.read"
  | "properties.review"
  | "properties.approve"
  | "properties.publish"
  | "properties.suspend"
  | "owners.read"
  | "owners.verify"
  | "owners.suspend"
  | "guests.read"
  | "guests.suspend"
  | "bookings.read"
  | "bookings.manage"
  | "bookings.cancel"
  | "payments.read"
  | "refunds.initiate"
  | "refunds.approve"
  | "payouts.manage"
  | "support.manage"
  | "content.manage"
  | "reports.export"
  | "staff.manage"
  | "roles.manage"
  | "settings.manage"
  | "audit.read"
  | "system.emergency_control";

export const staffRoles: readonly StaffRole[] = [
  "super_admin",
  "operations_admin",
  "property_reviewer",
  "finance_admin",
  "support_agent",
  "content_manager",
  "analyst",
];

export const allPermissions: StaffPermission[] = [
  "properties.read",
  "properties.review",
  "properties.approve",
  "properties.publish",
  "properties.suspend",
  "owners.read",
  "owners.verify",
  "owners.suspend",
  "guests.read",
  "guests.suspend",
  "bookings.read",
  "bookings.manage",
  "bookings.cancel",
  "payments.read",
  "refunds.initiate",
  "refunds.approve",
  "payouts.manage",
  "support.manage",
  "content.manage",
  "reports.export",
  "staff.manage",
  "roles.manage",
  "settings.manage",
  "audit.read",
  "system.emergency_control",
];

export const permissions: Record<StaffRole, readonly StaffPermission[]> = {
  super_admin: allPermissions,
  operations_admin: [
    "properties.read",
    "properties.review",
    "properties.approve",
    "properties.publish",
    "properties.suspend",
    "owners.read",
    "owners.verify",
    "owners.suspend",
    "guests.read",
    "guests.suspend",
    "bookings.read",
    "bookings.manage",
    "bookings.cancel",
    "support.manage",
    "audit.read",
  ],
  property_reviewer: ["properties.read", "properties.review", "properties.approve", "owners.read"],
  finance_admin: [
    "payments.read",
    "refunds.initiate",
    "refunds.approve",
    "payouts.manage",
    "reports.export",
    "audit.read",
  ],
  support_agent: ["guests.read", "bookings.read", "support.manage"],
  content_manager: ["content.manage"],
  analyst: ["reports.export"],
};

export function isCustomStaffRole(role: string): role is CustomStaffRole {
  return /^custom_[a-z0-9_]{3,40}$/.test(role);
}

export function isStaffRole(role: UserRole | null): role is StaffRole | CustomStaffRole {
  return role !== null && (staffRoles.includes(role as StaffRole) || isCustomStaffRole(role));
}

export function hasStaffPermission(
  roles: readonly UserRole[] | UserRole | null,
  permission: StaffPermission,
  configuredPermissions?: readonly StaffPermission[],
) {
  if (configuredPermissions) return configuredPermissions.includes(permission);
  const values = Array.isArray(roles) ? roles : [roles];
  return values.some(
    (role) =>
      staffRoles.includes(role as StaffRole) && permissions[role as StaffRole].includes(permission),
  );
}

export function roleLabel(role: UserRole) {
  return role.replace(/_/g, " ");
}
