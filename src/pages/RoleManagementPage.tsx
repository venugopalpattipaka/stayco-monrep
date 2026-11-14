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
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ColumnDef, ReusableTable } from "@/components/common/table";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";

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
  const [success, setSuccess] = useState("");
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
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const columns = useMemo<ColumnDef<UserRow>[]>(
    () => [
      {
        accessorKey: "displayName",
        header: "User",
        sortable: true,
        cell: ({ row }) => (
          <Link
            to={`/admin/staff/${row.id}`}
            className="inline-flex items-center gap-1.5 font-bold text-[#1b2e4b] hover:underline"
          >
            <span>{row.displayName}</span>
            <ExternalLink className="h-3 w-3 text-slate-400" />
          </Link>
        ),
      },
      {
        accessorKey: "email",
        header: "Email",
        sortable: true,
        cell: ({ row }) => <span className="font-mono text-slate-500">{row.email}</span>,
      },
      {
        id: "role",
        header: "Role",
        sortable: true,
        sortKey: "role",
        cell: ({ row }) => (
          <select
            aria-label={`Role for ${row.email}`}
            disabled={saving === row.id}
            value={row.role}
            onChange={(event) => void updateRole(row, event.target.value as UserRole)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs capitalize text-slate-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            {[...staffRoles, ...customRoles].map((role) => (
              <option key={role} value={role}>
                {roleLabel(role)}
              </option>
            ))}
          </select>
        ),
      },
    ],
    [customRoles, saving],
  );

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
        } else {
          setRolePermissions(
            staffRoles.includes(selectedRole as StaffRole)
              ? [...defaultPermissions[selectedRole as StaffRole]]
              : [],
          );
        }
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
    setSuccess("");
    try {
      await setUserRole(user.id, role);
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, role } : item)),
      );
      setSuccess(`Updated role for ${user.displayName || user.email} to ${roleLabel(role)}.`);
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
    setSuccess("");
    try {
      await adminOperation({
        action: "role_permissions",
        permissionRole: selectedRole,
        permissions: rolePermissions,
      });
      setSuccess(`Permissions saved for ${roleLabel(selectedRole)}.`);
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
      setSuccess(`Custom role ${newRoleName.trim()} created successfully.`);
    } catch (reason) {
      setError(roleOperationError(reason, "create"));
    } finally {
      setSavingPermissions(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            Access Control
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">Security & Roles</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Roles and Permissions
        </h1>
        <p className="mt-1 text-xs text-slate-500 max-w-3xl">
          Super Admin assigns server-enforced roles. Users must sign out and back in before a newly
          assigned role takes effect in their browser.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Permission Matrix Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 space-y-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
              Role Matrix
            </span>
            <h2 className="mt-1.5 text-base font-bold text-slate-900">Configure Staff Access</h2>
            <p className="mt-0.5 text-xs text-slate-500 max-w-xl">
              Toggle capabilities to control access. Changes are saved with an audit record and apply
              after the user refreshes their session.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs font-semibold text-slate-700">
              <span className="block mb-1 text-[11px] text-slate-500">Selected role:</span>
              <select
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value as ConfigurableRole)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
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
              className="inline-flex items-center gap-1.5 self-end rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#1b2e4b] shadow-xs hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create new role</span>
            </button>
          </div>
        </div>

        {/* Create Role Sub-panel */}
        {showCreateRole && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-900">Define New Custom Role</h3>
            <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
              <label className="block text-xs font-semibold text-slate-700">
                Role name
                <input
                  value={newRoleName}
                  onChange={(event) => setNewRoleName(event.target.value)}
                  placeholder="e.g. Regional Manager"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 text-xs"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Inherit base permissions
                <select
                  value={templateRole}
                  onChange={(event) => setTemplateRole(event.target.value as StaffRole)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 text-xs"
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
                className="min-h-[38px] rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50 active:scale-98"
              >
                Create role
              </button>
            </div>
          </div>
        )}

        {/* Permission Groups Checkbox Grid */}
        <div className="grid gap-4 lg:grid-cols-2">
          {permissionGroups.map((group) => (
            <fieldset
              key={group.label}
              className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
            >
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-slate-700">
                {group.label}
              </legend>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {group.permissions.map((permission) => {
                  const checked = rolePermissions.includes(permission);
                  return (
                    <label
                      key={permission}
                      className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border p-2.5 text-xs font-medium transition ${
                        checked
                          ? "border-[#1b2e4b] bg-white text-slate-900 shadow-xs"
                          : "border-slate-200 bg-white/60 text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      <span className="truncate">{permissionLabel(permission)}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(permission)}
                        className="h-4 w-4 rounded text-[#1b2e4b] focus:ring-0"
                      />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => void savePermissions()}
            disabled={savingPermissions}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50 active:scale-98"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingPermissions ? "Saving permissions..." : "Save permissions"}</span>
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
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 active:scale-98"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
            <span>Restore default access</span>
          </button>
        </div>
      </section>

      {/* Staff Assignments Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="border-b border-slate-100 bg-slate-50/60 p-4">
          <h2 className="text-sm font-bold text-slate-900">Assigned Staff Members</h2>
          <p className="text-xs text-slate-500">
            Active staff profiles and their assigned server-enforced roles.
          </p>
        </div>
        <ReusableTable
          columns={columns}
          data={users}
          getRowKey={(row) => row.id}
          emptyMessage="No staff members assigned."
          className="border-0 shadow-none rounded-none"
          paginationMode="client"
          pagination={{
            currentPage,
            pageSize,
            totalRecords: users.length,
            onPageChange: setCurrentPage,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setCurrentPage(1);
            },
            showPageSizeSelector: users.length > 5,
            pageSizeOptions: [5, 10, 20, 50],
          }}
        />
      </div>
    </div>
  );
}

export default RoleManagementPage;
