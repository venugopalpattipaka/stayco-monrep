import { readableAuthError } from "@/services/authService";
import { adminOperation, setUserRole } from "@/services/operationsService";
import { firestore } from "@/lib/firebase";
import {
  isStaffRole,
  permissions as defaultPermissions,
  roleLabel,
  staffRoles,
  type StaffPermission,
} from "@/lib/roles";
import type { CustomStaffRole, StaffRole, UserRole } from "@/types/firestore";
import { collection, getDocs } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const roles: UserRole[] = [...staffRoles, "owner", "guest"];
type ConfigurableRole = StaffRole | CustomStaffRole;
const permissionGroups: Array<{ label: string; permissions: StaffPermission[] }> = [
  {
    label: "Properties",
    permissions: [
      "properties.read",
      "properties.review",
      "properties.approve",
      "properties.publish",
      "properties.suspend",
    ],
  },
  {
    label: "Hosts and guests",
    permissions: [
      "owners.read",
      "owners.verify",
      "owners.suspend",
      "guests.read",
      "guests.suspend",
    ],
  },
  {
    label: "Bookings and payments",
    permissions: [
      "bookings.read",
      "bookings.manage",
      "bookings.cancel",
      "payments.read",
      "refunds.initiate",
      "refunds.approve",
      "payouts.manage",
    ],
  },
  {
    label: "Platform",
    permissions: [
      "support.manage",
      "content.manage",
      "reports.export",
      "staff.manage",
      "roles.manage",
      "settings.manage",
      "audit.read",
      "system.emergency_control",
    ],
  },
];

function permissionLabel(permission: StaffPermission) {
  return permission.replace(".", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

type UserRow = {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
};

function roleOperationError(reason: unknown, action: "create" | "save") {
  const code =
    reason && typeof reason === "object" && "code" in reason
      ? String((reason as { code: unknown }).code)
      : "";
  if (code === "functions/internal") {
    return action === "create"
      ? "The role could not be created because the secure role service is unavailable. Verify that the latest Firebase Functions deployment is active, then try again."
      : "The role permissions could not be saved because the secure role service is unavailable. Verify that the latest Firebase Functions deployment is active, then try again.";
  }
  return readableAuthError(reason);
}

export function RoleManagementPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<ConfigurableRole>("operations_admin");
  const [customRoles, setCustomRoles] = useState<CustomStaffRole[]>([]);
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [templateRole, setTemplateRole] = useState<StaffRole>("operations_admin");
  const [rolePermissions, setRolePermissions] = useState<StaffPermission[]>([
    ...defaultPermissions.operations_admin,
  ]);
  const [savingPermissions, setSavingPermissions] = useState(false);

  useEffect(() => {
    if (!firestore) return;
    void Promise.all([
      getDocs(collection(firestore, "users")),
      getDocs(collection(firestore, "roleDefinitions")),
    ])
      .then(([usersSnapshot, definitionsSnapshot]) => {
        const createdRoles = definitionsSnapshot.docs
          .map((item) => item.id)
          .filter((role): role is CustomStaffRole => /^custom_[a-z0-9_]{3,40}$/.test(role));
        setCustomRoles(createdRoles);
        const definition = definitionsSnapshot.docs.find((item) => item.id === selectedRole);
        const saved = definition?.data().permissions;
        if (Array.isArray(saved)) {
          setRolePermissions(
            saved.filter(
              (permission): permission is StaffPermission =>
                typeof permission === "string" &&
                (defaultPermissions.super_admin as readonly string[]).includes(permission),
            ),
          );
        } else
          setRolePermissions(
            staffRoles.includes(selectedRole as StaffRole)
              ? [...defaultPermissions[selectedRole as StaffRole]]
              : [],
          );
        const staffUsers = usersSnapshot.docs
          .map((item) => {
            const value = item.data();
            const savedRole = String(value.role ?? "guest") as UserRole;
            return {
              id: item.id,
              email: String(value.email ?? "No email"),
              displayName: String(value.displayName ?? "Unnamed user"),
              role: [...roles, ...createdRoles].includes(savedRole) ? savedRole : "guest",
            };
          })
          .filter((user) => isStaffRole(user.role))
          .sort((left, right) => left.email.localeCompare(right.email));
        setUsers(staffUsers);
      })
      .catch((reason) => setError(readableAuthError(reason)));
  }, [selectedRole]);

  async function updateRole(user: UserRow, role: UserRole) {
    setSaving(user.id);
    setError("");
    try {
      await setUserRole(user.id, role);
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, role } : item)),
      );
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setSaving(null);
    }
  }

  function togglePermission(permission: StaffPermission) {
    setRolePermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission],
    );
  }

  async function savePermissions() {
    setSavingPermissions(true);
    setError("");
    try {
      await adminOperation({
        action: "role_permissions",
        permissionRole: selectedRole,
        permissions: rolePermissions,
      });
    } catch (reason) {
      setError(roleOperationError(reason, "save"));
    } finally {
      setSavingPermissions(false);
    }
  }

  async function createRole() {
    const slug = newRoleName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const role = `custom_${slug}` as CustomStaffRole;
    if (!slug || !/^custom_[a-z0-9_]{3,40}$/.test(role)) {
      setError("Use a role name with at least 3 letters, numbers, or words separated by spaces.");
      return;
    }
    setSavingPermissions(true);
    setError("");
    try {
      const inheritedPermissions = [...defaultPermissions[templateRole]];
      await adminOperation({
        action: "role_permissions",
        permissionRole: role,
        permissions: inheritedPermissions,
        note: `Created custom role: ${newRoleName.trim()}`,
      });
      setCustomRoles((current) => [...new Set([...current, role])]);
      setSelectedRole(role);
      setRolePermissions(inheritedPermissions);
      setNewRoleName("");
      setShowCreateRole(false);
    } catch (reason) {
      setError(roleOperationError(reason, "create"));
    } finally {
      setSavingPermissions(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
        Access control
      </p>
      <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">Roles and permissions</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--color-muted-text)]">
        Super Admin assigns server-enforced roles. Users must sign out and back in before a newly
        assigned role takes effect in their browser.
      </p>
      {error ? (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <section className="mt-8 rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-amber)]">
              Role permission matrix
            </p>
            <h2 className="mt-2 font-display text-2xl text-[var(--color-navy)]">
              Configure staff access
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-muted-text)]">
              Toggle each capability to control staff access from the UI. Changes are saved with an
              audit record and apply after the user refreshes their session.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold text-[var(--color-navy)]">
              Staff role
              <select
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value as ConfigurableRole)}
                className="focus-ring mt-2 block rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm outline-none"
              >
                {staffRoles
                  .filter((role) => role !== "super_admin")
                  .map((role) => (
                    <option key={role} value={role}>
                      {roleLabel(role)}
                    </option>
                  ))}
                {customRoles.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setShowCreateRole((open) => !open)}
              className="focus-ring rounded-full border border-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)]"
            >
              Create new role
            </button>
          </div>
        </div>
        {showCreateRole ? (
          <div className="mt-5 grid gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <label className="text-sm font-semibold text-[var(--color-navy)]">
              Role name
              <input
                value={newRoleName}
                onChange={(event) => setNewRoleName(event.target.value)}
                placeholder="e.g. Regional reviewer"
                className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm outline-none"
              />
            </label>
            <label className="text-sm font-semibold text-[var(--color-navy)]">
              Start with
              <select
                value={templateRole}
                onChange={(event) => setTemplateRole(event.target.value as StaffRole)}
                className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm outline-none"
              >
                {staffRoles
                  .filter((role) => role !== "super_admin")
                  .map((role) => (
                    <option key={role} value={role}>
                      {roleLabel(role)}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void createRole()}
              disabled={savingPermissions}
              className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white disabled:opacity-60"
            >
              Create role
            </button>
          </div>
        ) : null}
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          {permissionGroups.map((group) => (
            <fieldset key={group.label} className="rounded-xl bg-[var(--color-surface)] p-4">
              <legend className="px-1 text-sm font-semibold text-[var(--color-navy)]">
                {group.label}
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {group.permissions.map((permission) => {
                  const checked = rolePermissions.includes(permission);
                  return (
                    <label
                      key={permission}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${checked ? "border-[var(--color-navy)] bg-white text-[var(--color-navy)]" : "border-transparent text-[var(--color-muted-text)]"}`}
                    >
                      {permissionLabel(permission)}
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(permission)}
                        className="h-4 w-4 accent-[var(--color-navy)]"
                      />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void savePermissions()}
            disabled={savingPermissions}
            className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white disabled:opacity-60"
          >
            {savingPermissions ? "Saving permissions..." : "Save permissions"}
          </button>
          <button
            type="button"
            onClick={() =>
              setRolePermissions(
                staffRoles.includes(selectedRole as StaffRole)
                  ? [...defaultPermissions[selectedRole as StaffRole]]
                  : [],
              )
            }
            disabled={savingPermissions}
            className="focus-ring rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Restore default access
          </button>
        </div>
      </section>
      <div className="mt-8 overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--color-surface)] text-[var(--color-navy)]">
            <tr>
              <th className="p-4">User</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-[var(--color-border)]">
                <td className="p-4 font-medium text-[var(--color-navy)]">
                  <Link
                    to={`/admin/staff/${user.id}`}
                    className="focus-ring rounded underline-offset-4 hover:underline"
                  >
                    {user.displayName}
                  </Link>
                </td>
                <td className="p-4 text-[var(--color-muted-text)]">{user.email}</td>
                <td className="p-4">
                  <select
                    aria-label={`Role for ${user.email}`}
                    disabled={saving === user.id}
                    value={user.role}
                    onChange={(event) => void updateRole(user, event.target.value as UserRole)}
                    className="focus-ring rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 capitalize outline-none disabled:opacity-60"
                  >
                    {[...staffRoles, ...customRoles].map((role) => (
                      <option key={role} value={role}>
                        {roleLabel(role)}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
