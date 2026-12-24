export const DEMO_PHONE_OTP = "123456";
const VERIFIED_PHONES_STORAGE_KEY = "stayco_verified_phones";
const PHONE_VERIFIED_EVENT = "stayco:phone-verified";

const accountVerifiedPhones = new Set<string>();
const verificationListeners = new Set<() => void>();

export function normalizeIndianMobile(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  const tenDigits = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(tenDigits) ? tenDigits : null;
}

function readStoredVerifiedPhones(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      window.localStorage.getItem(VERIFIED_PHONES_STORAGE_KEY) ??
      window.sessionStorage.getItem(VERIFIED_PHONES_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeStoredVerifiedPhones(phones: readonly string[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(phones.slice(-10));
    window.localStorage.setItem(VERIFIED_PHONES_STORAGE_KEY, serialized);
    window.sessionStorage.setItem(VERIFIED_PHONES_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

function notifyVerifiedPhoneChange(): void {
  verificationListeners.forEach((listener) => listener());
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(PHONE_VERIFIED_EVENT));
    } catch {
      // Ignore environments without CustomEvent constructor.
    }
  }
}

export function subscribeVerifiedPhones(listener: () => void): () => void {
  verificationListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      verificationListeners.delete(listener);
    };
  }
  const onEvent = () => listener();
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === VERIFIED_PHONES_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(PHONE_VERIFIED_EVENT, onEvent);
  window.addEventListener("storage", onStorage);
  return () => {
    verificationListeners.delete(listener);
    window.removeEventListener(PHONE_VERIFIED_EVENT, onEvent);
    window.removeEventListener("storage", onStorage);
  };
}

export function collectVerifiedPhones(
  ...sources: Array<readonly (string | null | undefined)[] | string | null | undefined>
): string[] {
  const unique = new Set<string>();
  for (const source of sources) {
    if (!source) continue;
    if (typeof source === "string") {
      const normalized = normalizeIndianMobile(source);
      if (normalized) unique.add(normalized);
      continue;
    }
    for (const item of source) {
      const normalized = normalizeIndianMobile(item);
      if (normalized) unique.add(normalized);
    }
  }
  return [...unique];
}

export function getAllKnownVerifiedPhones(
  ...extraSources: Array<readonly (string | null | undefined)[] | string | null | undefined>
): string[] {
  return collectVerifiedPhones(
    [...accountVerifiedPhones],
    readStoredVerifiedPhones(),
    ...extraSources,
  );
}

export function syncVerifiedPhones(
  phones: readonly (string | null | undefined)[],
  options?: { replaceAccount?: boolean },
): void {
  if (options?.replaceAccount) {
    accountVerifiedPhones.clear();
  }
  const normalizedList = collectVerifiedPhones(phones);
  for (const phone of normalizedList) {
    accountVerifiedPhones.add(phone);
  }
  if (normalizedList.length > 0 && typeof window !== "undefined") {
    const merged = Array.from(new Set([...readStoredVerifiedPhones(), ...normalizedList]));
    writeStoredVerifiedPhones(merged);
  }
  notifyVerifiedPhoneChange();
}

export function clearAccountVerifiedPhones(options?: { clearStorage?: boolean }): void {
  accountVerifiedPhones.clear();
  if (options?.clearStorage && typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(VERIFIED_PHONES_STORAGE_KEY);
      window.sessionStorage.removeItem(VERIFIED_PHONES_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  notifyVerifiedPhoneChange();
}

async function persistVerifiedPhoneToFirestore(normalizedPhone: string): Promise<void> {
  try {
    const [{ firebaseAuth, firestore }, firestoreSdk] = await Promise.all([
      import("@/lib/firebase"),
      import("firebase/firestore"),
    ]);
    const uid = firebaseAuth?.currentUser?.uid;
    if (!uid || !firestore) return;
    const { doc, getDoc, setDoc, serverTimestamp } = firestoreSdk;
    if (typeof doc !== "function" || typeof setDoc !== "function") return;
    const userRef = doc(firestore, "users", uid);
    const snapshot =
      typeof getDoc === "function" ? await getDoc(userRef).catch(() => null) : null;
    const existingList = Array.isArray(snapshot?.data?.()?.verifiedPhones)
      ? (snapshot!.data()!.verifiedPhones as unknown[]).filter(
          (item): item is string => typeof item === "string",
        )
      : [];
    const nextList = Array.from(
      new Set([...collectVerifiedPhones(existingList, [...accountVerifiedPhones]), normalizedPhone]),
    ).slice(-10);
    await setDoc(
      userRef,
      {
        verifiedPhones: nextList,
        ...(typeof serverTimestamp === "function" ? { updatedAt: serverTimestamp() } : {}),
      },
      { merge: true },
    ).catch(() => undefined);
  } catch {
    // Ignore persistence errors in offline/mocked test environments.
  }
}

export function markPhoneVerified(
  phone: string,
  options?: { skipFirestoreSync?: boolean },
): void {
  const normalized = normalizeIndianMobile(phone);
  if (!normalized) return;
  if (typeof window !== "undefined") {
    const existing = readStoredVerifiedPhones();
    if (!existing.includes(normalized)) {
      writeStoredVerifiedPhones([...existing, normalized]);
    }
  }
  notifyVerifiedPhoneChange();
  if (!options?.skipFirestoreSync) {
    void persistVerifiedPhoneToFirestore(normalized);
  }
}

export function isPhoneVerified(
  phone: string,
  authPhone?: string | null,
  verifiedPhones?: readonly (string | null | undefined)[],
): boolean {
  const normalized = normalizeIndianMobile(phone);
  if (!normalized) return false;
  const authNormalized = normalizeIndianMobile(authPhone);
  if (authNormalized && authNormalized === normalized) return true;
  if (accountVerifiedPhones.has(normalized)) return true;
  if (verifiedPhones?.some((entry) => normalizeIndianMobile(entry) === normalized)) {
    return true;
  }
  return readStoredVerifiedPhones().includes(normalized);
}
