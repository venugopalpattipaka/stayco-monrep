import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { createCoupon, listCoupons, type CouponRow } from "@/services/couponService";
import { listOwnerProperties } from "@/services/ownerService";
import { useEffect, useState } from "react";

export function CouponManagementPage({ hostMode = false }: { hostMode?: boolean }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<CouponRow[]>([]);
  const [properties, setProperties] = useState<Array<{ id: string; name?: string; title?: string }>>([]);
  const [code, setCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [validityDays, setValidityDays] = useState("10");
  const [propertyId, setPropertyId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      setRows(await listCoupons());
      if (hostMode && user) setProperties(await listOwnerProperties(user.uid));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load coupons.");
    }
  }
  useEffect(() => {
    void refresh();
  }, [hostMode, user?.uid]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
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
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to issue coupon.");
    } finally {
      setBusy(false);
    }
  }

  const content = (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
        {hostMode ? "Host promotions" : "Platform promotions"}
      </p>
      <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">Coupons</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-muted-text)]">
        {hostMode
          ? "Issue percentage discounts for one of your properties. Guests can redeem the code during checkout."
          : "Issue platform-wide percentage discounts that apply to every published property."}
      </p>
      <form onSubmit={submit} className="mt-8 rounded-3xl border border-[var(--color-border)] bg-white p-5 shadow-sm sm:p-7">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-semibold text-[var(--color-navy)]">
            Coupon code
            <input required value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="DIWALI10" className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border-strong)] px-3 py-3 font-normal" />
          </label>
          <label className="text-sm font-semibold text-[var(--color-navy)]">
            Discount percentage
            <input required type="number" min="1" max="100" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)} className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border-strong)] px-3 py-3 font-normal" />
          </label>
          <label className="text-sm font-semibold text-[var(--color-navy)]">
            Valid for (days)
            <input required type="number" min="1" max="365" value={validityDays} onChange={(event) => setValidityDays(event.target.value)} className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border-strong)] px-3 py-3 font-normal" />
          </label>
        </div>
        {hostMode ? (
          <label className="mt-4 block text-sm font-semibold text-[var(--color-navy)]">
            Property
            <select required value={propertyId} onChange={(event) => setPropertyId(event.target.value)} className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border-strong)] px-3 py-3 font-normal">
              <option value="">Choose a property</option>
              {properties.map((property) => <option key={property.id} value={property.id}>{property.title || property.name || property.id}</option>)}
            </select>
          </label>
        ) : null}
        <button disabled={busy} className="mt-5 rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Issuing..." : "Issue coupon"}
        </button>
        {message ? <p role="status" className="mt-3 text-sm text-[var(--color-muted-text)]">{message}</p> : null}
      </form>
      <div className="mt-8 overflow-x-auto rounded-3xl border border-[var(--color-border)] bg-white">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-[var(--color-surface)] text-xs uppercase tracking-[0.12em] text-[var(--color-muted-text)]">
            <tr><th className="p-4">Code</th><th className="p-4">Scope</th><th className="p-4">Discount</th><th className="p-4">Expires</th><th className="p-4">Status</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => <tr key={row.id} className="border-t border-[var(--color-border)]"><td className="p-4 font-semibold">{row.code}</td><td className="p-4">{row.scope === "platform" ? "All properties" : "Property coupon"}</td><td className="p-4">{row.discountPercent}%</td><td className="p-4">{row.expiresAt ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(row.expiresAt) : "—"}</td><td className="p-4">{row.active ? "Active" : "Inactive"}</td></tr>)}
          </tbody>
        </table>
        {!rows.length ? <p className="p-6 text-sm text-[var(--color-muted-text)]">No coupons issued yet.</p> : null}
      </div>
    </>
  );

  return hostMode ? (
    <OwnerShell title="Coupons">{content}</OwnerShell>
  ) : (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:py-12">{content}</section>
  );
}

export default CouponManagementPage;
