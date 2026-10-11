import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";

type CouponResult = { valid: boolean; code: string; discountPercent: number; expiresAt: number };

export async function validateCoupon(code: string, propertyId: string) {
  if (!firebaseFunctions) throw new Error("Coupons are not configured.");
  const call = httpsCallable<{ action: "validate"; code: string; propertyId: string }, CouponResult>(
    firebaseFunctions,
    "couponCommand",
  );
  return (await call({ action: "validate", code, propertyId })).data;
}

export type CouponRow = {
  id: string;
  code: string;
  scope: "platform" | "host";
  propertyId: string | null;
  discountPercent: number;
  issuedAt: number | null;
  expiresAt: number | null;
  active: boolean;
};

export async function listCoupons() {
  if (!firebaseFunctions) throw new Error("Coupons are not configured.");
  const call = httpsCallable<{ action: "list" }, { coupons: CouponRow[] }>(
    firebaseFunctions,
    "couponCommand",
  );
  return (await call({ action: "list" })).data.coupons;
}

export async function createCoupon(input: {
  code: string;
  discountPercent: number;
  validityDays: number;
  propertyId?: string;
}) {
  if (!firebaseFunctions) throw new Error("Coupons are not configured.");
  const call = httpsCallable(firebaseFunctions, "couponCommand");
  return (
    await call({ action: "create", ...input, code: input.code.trim().toUpperCase() })
  ).data as { ok: boolean; code: string; expiresAt: number };
}
