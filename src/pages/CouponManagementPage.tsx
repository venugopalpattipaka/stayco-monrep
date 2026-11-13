import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import { createCoupon, listCoupons, type CouponRow } from "@/services/couponService";
import { listOwnerProperties } from "@/services/ownerService";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Percent,
  Plus,
  Tag,
  Ticket,
} from "lucide-react";

export function CouponManagementPage({ hostMode = false }: { hostMode?: boolean }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<CouponRow[]>([]);
  const [properties, setProperties] = useState<Array<{ id: string; name?: string; title?: string }>>([]);
  const [code, setCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [validityDays, setValidityDays] = useState("10");
  const [propertyId, setPropertyId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      setRows(await listCoupons());
      if (hostMode && user) setProperties(await listOwnerProperties(user.uid));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load coupons.");
    }
  }

  useEffect(() => {
    void refresh();
  }, [hostMode, user?.uid]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await createCoupon({
        code,
        discountPercent: Number(discountPercent),
        validityDays: Number(validityDays),
        ...(hostMode ? { propertyId } : {}),
      });
      setCode("");
      setMessage("Coupon issued successfully.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to issue coupon.");
    } finally {
      setBusy(false);
    }
  }

  const content = (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            {hostMode ? "Host Marketing" : "Promotional Engine"}
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">Discount Coupons</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Coupons
        </h1>
        <p className="mt-1 text-xs text-slate-500 max-w-2xl">
          {hostMode
            ? "Issue percentage discounts for one of your properties. Guests can redeem the code during checkout."
            : "Issue platform-wide percentage discounts that apply to checkout on any published property."}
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

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {/* Create Coupon Form */}
      <form
        onSubmit={submit}
        className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-900">Issue New Coupon</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-bold text-slate-700">
            Coupon code
            <input
              required
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="e.g. DIWALI10"
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs font-mono uppercase focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Discount percentage (%)
            <input
              required
              type="number"
              min="1"
              max="100"
              value={discountPercent}
              onChange={(event) => setDiscountPercent(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Validity period (days)
            <input
              required
              type="number"
              min="1"
              max="365"
              value={validityDays}
              onChange={(event) => setValidityDays(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
        </div>

        {hostMode && (
          <label className="block text-xs font-bold text-slate-700">
            Target property
            <select
              required
              value={propertyId}
              onChange={(event) => setPropertyId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <option value="">Choose a property</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || p.name || p.id}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{busy ? "Issuing..." : "Issue coupon"}</span>
        </button>
      </form>

      {/* Coupons Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50/80 font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3.5">Code</th>
                <th className="px-4 py-3.5">Scope</th>
                <th className="px-4 py-3.5">Discount</th>
                <th className="px-4 py-3.5">Expires</th>
                <th className="px-4 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-4 py-3.5 font-mono font-bold text-slate-900">{row.code}</td>
                  <td className="px-4 py-3.5 capitalize text-slate-700">
                    {row.scope === "platform" ? "All properties" : "Property coupon"}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-emerald-700">
                    {row.discountPercent}%
                  </td>
                  <td className="px-4 py-3.5 text-slate-500">
                    {row.expiresAt
                      ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
                          row.expiresAt,
                        )
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        row.active
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {row.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="p-8 text-center text-xs text-slate-500">No coupons issued yet.</p>
        )}
      </div>
    </div>
  );

  return hostMode ? (
    <OwnerShell title="Coupons">{content}</OwnerShell>
  ) : (
    <div className="mx-auto max-w-5xl">{content}</div>
  );
}

export default CouponManagementPage;
