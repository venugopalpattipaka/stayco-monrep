import { useState } from "react";
import { Modal } from "@/components/Modal";
import { toast } from "sonner";
import { Copy, Check, ShieldCheck, UserCheck, AlertCircle } from "lucide-react";
import { inviteStaff } from "@/services/propertyStaffService";
import { getPublicSiteOrigin, shareLinkOrCopy } from "@/platform";
import {
  DEFAULT_SUPERVISOR_PERMISSIONS,
  type PropertyPermission,
} from "@/types/propertyStaff";

const PERMISSION_LABELS: Record<PropertyPermission, { label: string; desc: string }> = {
  "bookings.read": {
    label: "View Bookings",
    desc: "View guest reservations and booking calendar for assigned properties",
  },
  "bookings.request_create": {
    label: "Request Booking Creation",
    desc: "Draft and submit new booking requests (requires owner approval)",
  },
  "bookings.request_modify": {
    label: "Request Booking Modification",
    desc: "Request date or party changes for existing bookings (requires owner approval)",
  },
  "bookings.request_confirm": {
    label: "Request Booking Confirmation",
    desc: "Request offline/in-person booking confirmation (requires owner approval)",
  },
  "bookings.request_cancel": {
    label: "Request Cancellation",
    desc: "Request booking cancellation and refund review (requires owner approval)",
  },
  "guests.read": {
    label: "View Guest Details",
    desc: "Access guest contact details for operational communication",
  },
  "guests.manage": {
    label: "Operational Notes",
    desc: "Add operational arrival notes and stay notes for guests",
  },
  "guests.checkin": {
    label: "Record Check-In",
    desc: "Mark guests checked in on their arrival date",
  },
  "guests.checkout": {
    label: "Record Check-Out",
    desc: "Mark guests checked out on departure",
  },
  "payments.read_booking_status": {
    label: "View Payment Status",
    desc: "View booking-level payment status and outstanding dues (no revenue totals)",
  },
  "payments.collect_authorized": {
    label: "Collect Authorized Payments",
    desc: "Collect authorized pay-at-property dues with audit trail",
  },
  "refunds.request": {
    label: "Request Refund Processing",
    desc: "Submit refund requests for owner review (owner approval mandatory)",
  },
};

export function AddStaffModal({
  propertyId,
  propertyName,
  onClose,
  onSuccess,
}: {
  propertyId: string;
  propertyName: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<PropertyPermission[]>(
    DEFAULT_SUPERVISOR_PERMISSIONS,
  );
  const [busy, setBusy] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<{
    invitationId: string;
    rawToken: string;
    inviteUrl: string;
    expiresAt: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const togglePermission = (perm: PropertyPermission) => {
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter the staff member's name.");
      return;
    }
    const cleanPhone = phone.trim().replace(/\s+/g, "");
    if (!cleanPhone || cleanPhone.length < 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    const formattedPhone = cleanPhone.startsWith("+") ? cleanPhone : `+91${cleanPhone.replace(/^0+/, "")}`;

    setBusy(true);
    try {
      const res = await inviteStaff({
        propertyId,
        name: name.trim(),
        phone: formattedPhone,
        email: email.trim() || undefined,
        permissions: selectedPermissions,
      });

      const inviteUrl = `${getPublicSiteOrigin()}/invitation/accept?id=${res.invitationId}&token=${res.rawToken}`;
      setCreatedInvite({
        invitationId: res.invitationId,
        rawToken: res.rawToken,
        inviteUrl,
        expiresAt: res.expiresAt,
      });
      toast.success("Staff invitation generated successfully!");
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || "Failed to generate staff invitation.");
    } finally {
      setBusy(false);
    }
  };

  const copyInviteLink = () => {
    if (!createdInvite) return;
    void shareLinkOrCopy({
      title: `StayCo Supervisor Invitation - ${propertyName}`,
      text: `Accept your StayCo supervisor invitation for ${propertyName}`,
      url: createdInvite.inviteUrl,
    })
      .then((outcome) => {
        if (outcome === "copied") {
          setCopied(true);
          toast.success("Invitation link copied to clipboard!");
          setTimeout(() => setCopied(false), 3000);
        }
      })
      .catch(() => toast.error("Could not share invitation link."));
  };

  return (
    <Modal
      title={createdInvite ? "Invitation Created" : "Add Property Staff"}
      description={
        createdInvite
          ? `Share this secure link with ${name} to delegate operations for ${propertyName}.`
          : `Invite a supervisor to manage daily guest operations for ${propertyName}.`
      }
      onClose={onClose}
      wide
    >
      {createdInvite ? (
        <div className="space-y-5 p-1">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex items-center gap-2.5 text-emerald-900 font-bold">
              <UserCheck className="size-5 text-emerald-600" />
              <span>Invitation Ready for {name}</span>
            </div>
            <p className="mt-1.5 text-xs text-emerald-700 leading-relaxed">
              This link is secure, single-use, and valid for 7 days. The supervisor will sign in to accept and activate their assigned operations dashboard.
            </p>

            <div className="mt-4 flex items-center gap-2">
              <input
                readOnly
                value={createdInvite.inviteUrl}
                className="flex-1 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-xs font-mono text-slate-800 outline-none select-all"
              />
              <button
                type="button"
                onClick={copyInviteLink}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#203759] active:scale-95 transition cursor-pointer"
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                <span>{copied ? "Copied" : "Copy Link"}</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Next Steps:</p>
            <p>1. Send the link to {name} via WhatsApp or SMS.</p>
            <p>2. Once accepted, they gain access to view bookings and manage check-ins.</p>
            <p>3. All booking changes they submit will require your approval before taking effect.</p>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-black transition cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleInvite} className="space-y-5 p-1">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Supervisor Full Name *
              </label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-1 focus:ring-[#1b2e4b]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Mobile Number *
              </label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile (e.g. 9876543210)"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-1 focus:ring-[#1b2e4b]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Email Address (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ramesh@example.com"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-1 focus:ring-[#1b2e4b]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900">
            <div className="flex items-center gap-2 font-bold text-amber-950">
              <ShieldCheck className="size-4 text-amber-700" />
              <span>Mandatory Owner Approval Policy</span>
            </div>
            <p className="mt-1 leading-relaxed">
              Supervisors can view reservations and record guest check-ins. However, all booking creations, modifications, and cancellations requested by supervisors <strong>MUST be approved by you</strong> before updating records or inventory.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Configured Permissions ({selectedPermissions.length})
            </h4>
            <div className="max-h-56 overflow-y-auto space-y-2 rounded-xl border border-slate-200 p-3 bg-slate-50/50">
              {(Object.keys(PERMISSION_LABELS) as PropertyPermission[]).map((perm) => {
                const info = PERMISSION_LABELS[perm];
                const checked = selectedPermissions.includes(perm);
                return (
                  <label
                    key={perm}
                    className="flex items-start gap-2.5 p-1.5 rounded-lg hover:bg-white transition cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(perm)}
                      className="mt-0.5 size-4 rounded border-slate-300 text-[#1b2e4b] focus:ring-[#1b2e4b]"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900">{info.label}</p>
                      <p className="text-[11px] text-slate-500">{info.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#203759] disabled:opacity-50 transition cursor-pointer"
            >
              {busy ? "Generating Invitation..." : "Send Invitation"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
