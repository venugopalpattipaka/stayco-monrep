import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  type ConfirmationResult,
  getRedirectResult,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  signInWithPopup,
  signInWithRedirect,
  signInWithPhoneNumber,
  signOut,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  firebaseAuth,
  firestore,
  isFirebaseConfigured,
  isGoogleAuthEnabled,
  isPhoneAuthEnabled,
  firebaseFunctions,
} from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";
import {
  getCurrentOrigin,
  isMultiDomainRoutingEnabled,
  type AppKey,
} from "@/lib/domainConfig";
import { clearLocalLoginSession, seedLocalLoginSession } from "@/lib/localAuthCache";
import { setSigningOut } from "@/lib/signOutState";
import {
  clearAccountVerifiedPhones,
  getAllKnownVerifiedPhones,
  markPhoneVerified,
  normalizeIndianMobile,
} from "@/lib/verifiedPhones";
import type { UserRole } from "@/types/firestore";
import {
  confirmPhoneOtpNative,
  isNativePlatform,
  sendPhoneOtpNative,
  signInWithGoogleNative,
  signOutNative,
  unregisterNativePushNotifications,
} from "@/platform";

export type AuthMethod = "email" | "google" | "phone";
export type ProfileDetails = {
  displayName: string;
  dateOfBirth: string;
  mobileNumber: string;
  alternateMobileNumber: string;
  preferredContactMethod: "email" | "mobile" | "alternative_mobile";
  interests: string[];
};
export const supportedAuthMethods: AuthMethod[] = isGoogleAuthEnabled
  ? ["email", "phone", "google"]
  : ["email", "phone"];
let phoneConfirmation: ConfirmationResult | null = null;
let phoneVerifier: RecaptchaVerifier | null = null;
let pendingMobileOtpPhone: string | null = null;
let phoneFlowGeneration = 0;
const phoneChallengeListeners = new Set<(visible: boolean) => void>();

function notifyPhoneChallenge(visible: boolean) {
  phoneChallengeListeners.forEach((listener) => listener(visible));
}

export function subscribePhoneVerificationPrompt(listener: (visible: boolean) => void) {
  phoneChallengeListeners.add(listener);
  return () => {
    phoneChallengeListeners.delete(listener);
  };
}

export function resetPhoneVerifier(containerId = "phone-recaptcha") {
  phoneFlowGeneration += 1;
  try {
    phoneVerifier?.clear();
  } catch {
    // ignore stale verifier clear error
  }
  phoneVerifier = null;
  phoneConfirmation = null;
  pendingMobileOtpPhone = null;
  notifyPhoneChallenge(false);
  if (typeof document !== "undefined") {
    document.getElementById(containerId)?.replaceChildren();
  }
}

function required() {
  if (!firebaseAuth || !firestore || !isFirebaseConfigured)
    throw new Error(
      "Firebase is not configured. Add the public VITE_FIREBASE_* values before using accounts.",
    );
}
export function readableAuthError(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  const rawMessage = (
    error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : error instanceof Error
        ? error.message
        : ""
  )
    .replace(/\s*\[\d{3}\]\s*$/, "")
    .trim();
  const authMessages: Record<string, string> = {
    "auth/invalid-credential":
      "That email or password is not recognised. If you signed up with Google, continue with Google instead.",
    "auth/invalid-login-credentials":
      "That email or password is not recognised. If you signed up with Google, continue with Google instead.",
    "auth/user-not-found": "That email or password is not recognised.",
    "auth/wrong-password": "That email or password is not recognised.",
    "auth/email-already-in-use": "An account already uses this email address.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Choose a stronger password.",
    "auth/popup-closed-by-user": "Google sign-in was closed before it completed.",
    "auth/popup-blocked":
      "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.",
    "auth/cancelled-popup-request": "Another Google sign-in window was opened. Please try again.",
    "auth/account-exists-with-different-credential":
      "An account already exists with this email using another sign-in method. Try Email OTP or Mobile OTP.",
    "auth/invalid-verification-code":
      "That verification code is not valid. Check the 6 digits and try again.",
    "auth/code-expired": "That verification code has expired. Request a new code and try again.",
    "auth/user-disabled": "This account has been suspended. Please contact StayCo support.",
    "auth/network-request-failed":
      "We could not reach the sign-in service. Check your connection and try again.",
    "auth/operation-not-allowed":
      "Firebase rejected phone sign-in. Confirm Phone Authentication is enabled and India (+91) is allowed in the SMS region policy.",
    "auth/invalid-phone-number":
      "Enter a valid mobile number with its country code, for example +91 79937 56362.",
    "auth/quota-exceeded": "SMS sign-in has reached its limit. Please wait and try again later.",
    "auth/captcha-check-failed":
      "Mobile verification could not start in this browser. Please try again or continue with Email / Google.",
    "auth/invalid-app-credential": isNativePlatform()
      ? "Mobile verification could not be completed for this app build. Please try again or sign in with Email or Google."
      : "Mobile SMS verification could not start on this browser. Please try again or continue with Email / Google.",
    "auth/missing-app-credential":
      "Mobile verification could not start. Please try again or continue with Email / Google.",
    "auth/app-not-authorized":
      "This staging website is not authorised for phone sign-in. Add its domain in Firebase Authentication settings.",
    "auth/recaptcha-not-enabled":
      "Phone sign-in needs reCAPTCHA enabled in the staging Firebase project.",
    "auth/internal-error":
      "Firebase could not start SMS verification. In staging, enable the Phone provider under Authentication → Sign-in method, then confirm stayo-staging.web.app is an authorised domain.",
    "auth/missing-phone-number": "Enter a valid mobile number with its country code.",
    "auth/unauthorized-domain":
      "This website is not authorised for Firebase sign-in. Please contact StayCo support.",
    "auth/invalid-api-key":
      "The sign-in service configuration is invalid. Please contact StayCo support.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/requires-recent-login":
      "For security, please sign out and sign in again before changing your email address.",
    "auth/expired-action-code":
      "That verification link has expired. Request a new verification email and try again.",
    "auth/invalid-action-code":
      "That verification link is invalid or was already used. Request a new verification email.",
    "permission-denied":
      "Your account profile update was blocked by security rules. Please refresh and sign in again.",
  };
  if (authMessages[code]) return authMessages[code];

  if (code.startsWith("functions/")) {
    const shortCode = code.slice("functions/".length);
    if (code === "functions/internal") {
      return "The secure server action could not be completed. Please try again or check the Firebase Functions deployment.";
    }
    if (
      rawMessage &&
      rawMessage.toLowerCase() !== shortCode &&
      rawMessage !== code &&
      !rawMessage.startsWith("FirebaseError:")
    ) {
      return rawMessage;
    }
    const functionFallbacks: Record<string, string> = {
      "functions/permission-denied": "You do not have permission to complete this action.",
      "functions/failed-precondition": "This action cannot be completed in the current state.",
      "functions/resource-exhausted": "Too many requests. Please wait a moment and try again.",
      "functions/unavailable":
        "The authentication service is temporarily unavailable. Please try again shortly.",
      "functions/unauthenticated": "Please sign in and try again.",
      "functions/invalid-argument": "Please check your details and try again.",
      "functions/deadline-exceeded": "The request expired or timed out. Please try again.",
    };
    if (functionFallbacks[code]) return functionFallbacks[code];
  }

  if (error instanceof FirebaseError) {
    if (rawMessage && !rawMessage.startsWith("Firebase: Error (")) {
      return rawMessage;
    }
    return "We could not complete that request. Please try again.";
  }
  return rawMessage || "We could not complete that request.";
}
async function createUserDocument(user: User, displayName?: string) {
  required();
  const userRef = doc(firestore!, "users", user.uid);
  const existing = await getDoc(userRef);
  if (!existing.exists()) {
    const authPhone = normalizeIndianMobile(user.phoneNumber);
    if (authPhone) {
      markPhoneVerified(authPhone, { skipFirestoreSync: true });
    }
    seedLocalLoginSession({
      uid: user.uid,
      roles: ["guest"],
      profileComplete: false,
      isNewUser: true,
      ...(authPhone ? { verifiedPhones: [authPhone] } : {}),
      profileData: {
        displayName: displayName ?? user.displayName ?? "Guest",
        mobileNumber: user.phoneNumber ?? "",
        profileComplete: false,
      },
    });
    await setDoc(userRef, {
      email: user.email ?? "",
      ...(user.phoneNumber ? { mobileNumber: user.phoneNumber } : {}),
      displayName: displayName ?? user.displayName ?? "Guest",
      photoURL: user.photoURL ?? null,
      role: "guest",
      profileComplete: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  const existingData = existing.data() as
    | {
        displayName?: string;
        photoURL?: string | null;
        profileComplete?: boolean;
        mobileNumber?: string;
        alternateMobileNumber?: string;
        preferredContactMethod?: "email" | "mobile" | "alternative_mobile";
        dateOfBirth?: string;
        interests?: string[];
        guestRecordId?: string;
        staffRecordId?: string;
        role?: UserRole;
        roles?: UserRole[];
        verifiedPhones?: string[];
      }
    | undefined;
  const authPhone = normalizeIndianMobile(user.phoneNumber);
  if (authPhone) {
    markPhoneVerified(authPhone, { skipFirestoreSync: true });
  }
  const seedRoles = Array.isArray(existingData?.roles)
    ? existingData!.roles
    : existingData?.role
      ? [existingData.role]
      : undefined;
  seedLocalLoginSession({
    uid: user.uid,
    roles: seedRoles,
    profileComplete: existingData?.profileComplete !== false,
    isNewUser: false,
    verifiedPhones: [
      ...(Array.isArray(existingData?.verifiedPhones) ? existingData!.verifiedPhones : []),
      ...(authPhone ? [authPhone] : []),
    ],
    profileData: {
      displayName: displayName ?? user.displayName ?? existingData?.displayName ?? "Guest",
      mobileNumber: existingData?.mobileNumber ?? user.phoneNumber ?? "",
      alternateMobileNumber: existingData?.alternateMobileNumber ?? "",
      preferredContactMethod: existingData?.preferredContactMethod ?? "email",
      dateOfBirth: existingData?.dateOfBirth ?? "",
      interests: Array.isArray(existingData?.interests) ? existingData.interests : [],
      guestRecordId: existingData?.guestRecordId,
      staffRecordId: existingData?.staffRecordId,
      role: existingData?.role,
      verifiedPhones: existingData?.verifiedPhones,
      profileComplete: existingData?.profileComplete,
    },
  });
  await setDoc(
    userRef,
    {
      displayName: displayName ?? user.displayName ?? existingData?.displayName ?? "Guest",
      photoURL: user.photoURL ?? existingData?.photoURL ?? null,
      ...(user.phoneNumber ? { mobileNumber: user.phoneNumber } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
export async function registerWithEmail(displayName: string, email: string, password: string) {
  required();
  const credential = await createUserWithEmailAndPassword(firebaseAuth!, email, password);
  await updateProfile(credential.user, { displayName });
  await createUserDocument(credential.user, displayName);
  await sendEmailVerification(credential.user);
  return credential.user;
}
export async function signInWithEmail(email: string, password: string) {
  required();
  return (await signInWithEmailAndPassword(firebaseAuth!, email.trim(), password)).user;
}
export async function sendEmailOtp(email: string) {
  required();
  if (!firebaseFunctions) throw new Error("Firebase Functions are not configured.");
  await httpsCallable(firebaseFunctions, "requestEmailOtp")({ email: email.trim() });
}
export type OtpRoutingContext = {
  requestedApp?: AppKey | null;
  redirectPath?: string | null;
  currentOrigin?: string | null;
};

export type OtpDestinationInfo = {
  app: AppKey;
  origin: string;
  path: string;
  callbackUrl?: string;
};

let pendingOtpDestination: OtpDestinationInfo | null = null;

export function consumePendingOtpDestination(): OtpDestinationInfo | null {
  const next = pendingOtpDestination;
  pendingOtpDestination = null;
  return next;
}

function resolveOtpRoutingPayload(routing?: OtpRoutingContext): OtpRoutingContext {
  if (routing) return routing;
  if (typeof window === "undefined" || isNativePlatform() || !isMultiDomainRoutingEnabled()) {
    return {};
  }
  const searchParams = new URLSearchParams(window.location.search);
  const rawApp = searchParams.get("app");
  const requestedApp =
    rawApp === "guest" || rawApp === "host" || rawApp === "admin" || rawApp === "support"
      ? rawApp
      : null;
  const redirectPath = searchParams.get("redirect");
  return {
    ...(requestedApp ? { requestedApp } : {}),
    ...(redirectPath ? { redirectPath } : {}),
    currentOrigin: getCurrentOrigin(),
  };
}

export async function verifyEmailOtp(email: string, code: string, routing?: OtpRoutingContext) {
  required();
  if (!firebaseFunctions) throw new Error("Firebase Functions are not configured.");
  pendingOtpDestination = null;
  const resolvedRouting = resolveOtpRoutingPayload(routing);
  const shouldDeferToken =
    typeof window !== "undefined" &&
    window.location.pathname === "/login" &&
    !isNativePlatform() &&
    isMultiDomainRoutingEnabled();
  const payload: { email: string; code: string; deferLocalToken?: boolean } & OtpRoutingContext = {
    email: email.trim(),
    code: code.trim(),
    ...(resolvedRouting.requestedApp ? { requestedApp: resolvedRouting.requestedApp } : {}),
    ...(resolvedRouting.redirectPath ? { redirectPath: resolvedRouting.redirectPath } : {}),
    ...(resolvedRouting.currentOrigin ? { currentOrigin: resolvedRouting.currentOrigin } : {}),
    ...(shouldDeferToken ? { deferLocalToken: true } : {}),
  };
  const result = await httpsCallable<
    typeof payload,
    {
      token: string;
      isNewUser: boolean;
      profileComplete?: boolean;
      role?: string;
      roles?: string[];
      destination?: OtpDestinationInfo;
    }
  >(
    firebaseFunctions,
    "verifyEmailOtp",
  )(payload);
  pendingOtpDestination = result.data.destination ?? null;
  const canDeferLocalSignIn =
    typeof window !== "undefined" &&
    window.location.pathname === "/login" &&
    !isNativePlatform() &&
    isMultiDomainRoutingEnabled() &&
    Boolean(result.data.destination?.callbackUrl);
  const user = canDeferLocalSignIn
    ? (firebaseAuth!.currentUser as User)
    : (await signInWithCustomToken(firebaseAuth!, result.data.token)).user;
  let profileComplete: boolean;
  let hydratedDoc: Record<string, unknown> | undefined;
  if (typeof result.data.profileComplete === "boolean") {
    profileComplete = result.data.profileComplete;
  } else if (!canDeferLocalSignIn && user?.uid && firestore) {
    const snap = await Promise.resolve(getDoc(doc(firestore, "users", user.uid))).catch(() => null);
    hydratedDoc =
      snap && typeof snap.exists === "function" && snap.exists()
        ? (snap.data() as Record<string, unknown>)
        : undefined;
    profileComplete = hydratedDoc ? hydratedDoc.profileComplete !== false : !result.data.isNewUser;
  } else {
    profileComplete = !result.data.isNewUser;
  }
  if (!canDeferLocalSignIn && user?.uid) {
    const resolvedRoles = (
      Array.isArray(result.data.roles)
        ? result.data.roles
        : result.data.role
          ? [result.data.role]
          : ["guest"]
    ) as UserRole[];
    seedLocalLoginSession({
      uid: user.uid,
      roles: resolvedRoles,
      profileComplete,
      isNewUser: result.data.isNewUser,
      ...(Array.isArray(hydratedDoc?.verifiedPhones)
        ? {
            verifiedPhones: (hydratedDoc!.verifiedPhones as unknown[]).filter(
              (v): v is string => typeof v === "string",
            ),
          }
        : {}),
      profileData: {
        displayName:
          (typeof hydratedDoc?.displayName === "string" ? hydratedDoc.displayName : undefined) ??
          user.displayName ??
          email.trim().split("@")[0] ??
          "Guest",
        mobileNumber:
          typeof hydratedDoc?.mobileNumber === "string" ? hydratedDoc.mobileNumber : undefined,
        profileComplete,
      },
    });
  }
  return {
    user,
    isNewUser: result.data.isNewUser,
    profileComplete,
    role: result.data.role,
    roles: result.data.roles,
    destination: result.data.destination,
  };
}
function createGoogleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  if (!firebaseAuth || !isFirebaseConfigured || isNativePlatform()) return null;
  const result = await getRedirectResult(firebaseAuth);
  if (!result?.user) return null;
  await createUserDocument(result.user);
  return result.user;
}

export async function signInWithGoogle(): Promise<User | null> {
  required();
  if (!isGoogleAuthEnabled) throw new Error("Google sign-in is not enabled for this environment.");
  if (isNativePlatform()) {
    const user = await signInWithGoogleNative(firebaseAuth!);
    await createUserDocument(user);
    return user;
  }
  const provider = createGoogleProvider();
  try {
    const user = (await signInWithPopup(firebaseAuth!, provider)).user;
    await createUserDocument(user);
    return user;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem("stayco_oauth_redirect_pending", "1");
        } catch {
          // ignore storage errors
        }
      }
      await signInWithRedirect(firebaseAuth!, provider);
      return null;
    }
    throw error;
  }
}
const SERVER_MOBILE_OTP_FALLBACK_CODES = new Set([
  "functions/failed-precondition",
  "functions/not-found",
  "functions/unimplemented",
]);

function readErrorCode(error: unknown): string {
  return error && typeof error === "object" && "code" in error
    ? String((error as { code: unknown }).code)
    : "";
}

function clearVerifierMount(container: HTMLElement | null) {
  try {
    phoneVerifier?.clear();
  } catch {
    // ignore stale verifier clear error
  }
  phoneVerifier = null;
  if (container) container.replaceChildren();
}

async function requestPhoneCodeWithRecaptcha(
  phoneNumber: string,
  container: HTMLElement | null,
  containerId: string,
  size: "invisible" | "normal",
  timeoutMs: number,
  generation: number,
): Promise<ConfirmationResult> {
  clearVerifierMount(container);
  let target: HTMLElement | string = containerId;
  if (container && typeof document !== "undefined") {
    const mountNode = document.createElement("div");
    container.replaceChildren(mountNode);
    target = mountNode;
  }

  const verifier = new RecaptchaVerifier(firebaseAuth!, target, {
    size,
    "expired-callback": () => {
      if (phoneVerifier === verifier) {
        clearVerifierMount(container);
      }
    },
  });
  phoneVerifier = verifier;

  let timer: number | undefined;
  try {
    await verifier.render();
    if (generation !== phoneFlowGeneration) {
      throw new Error("Verification was cancelled.");
    }
    const confirmation = await Promise.race([
      signInWithPhoneNumber(firebaseAuth!, phoneNumber, verifier),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(
          () =>
            reject(
              new Error(
                size === "invisible"
                  ? "Mobile verification took too long to start. Try again."
                  : "Security check timed out. Please tick 'I'm not a robot' and try again.",
              ),
            ),
          timeoutMs,
        );
      }),
    ]);
    if (generation !== phoneFlowGeneration) {
      throw new Error("Verification was cancelled.");
    }
    return confirmation;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

export type SendPhoneCodeOptions = {
  onChallengePrompt?: (visible: boolean) => void;
};

export async function sendPhoneSignUpCode(
  phoneNumber: string,
  containerId = "phone-recaptcha",
  options?: SendPhoneCodeOptions,
): Promise<"code_sent" | "auto_signed_in"> {
  required();
  pendingMobileOtpPhone = null;
  phoneConfirmation = null;
  options?.onChallengePrompt?.(false);
  notifyPhoneChallenge(false);

  if (firebaseFunctions) {
    try {
      await httpsCallable(firebaseFunctions, "requestMobileOtp")({ phone: phoneNumber.trim() });
      pendingMobileOtpPhone = phoneNumber.trim();
      return "code_sent";
    } catch (serverOtpError) {
      const code = readErrorCode(serverOtpError);
      if (!SERVER_MOBILE_OTP_FALLBACK_CODES.has(code)) {
        throw serverOtpError;
      }
    }
  }

  if (!isPhoneAuthEnabled) {
    throw new Error("Mobile OTP gateway is not configured for this environment yet.");
  }

  if (isNativePlatform()) {
    const outcome = await sendPhoneOtpNative(firebaseAuth!, phoneNumber);
    if (outcome.status === "auto_signed_in") {
      await createUserDocument(outcome.user);
      return "auto_signed_in";
    }
    return "code_sent";
  }

  const generation = ++phoneFlowGeneration;
  const container = typeof document !== "undefined" ? document.getElementById(containerId) : null;

  try {
    phoneConfirmation = await requestPhoneCodeWithRecaptcha(
      phoneNumber,
      container,
      containerId,
      "invisible",
      25_000,
      generation,
    );
    clearVerifierMount(container);
    return "code_sent";
  } catch (error) {
    clearVerifierMount(container);
    phoneConfirmation = null;
    throw error;
  }
}
export async function confirmPhoneSignUp(
  code: string,
  displayName?: string,
  routing?: OtpRoutingContext,
) {
  if (pendingMobileOtpPhone) {
    required();
    if (!firebaseFunctions) throw new Error("Firebase Functions are not configured.");
    pendingOtpDestination = null;
    const targetPhone = pendingMobileOtpPhone;
    const resolvedRouting = resolveOtpRoutingPayload(routing);
    const shouldDeferToken =
      typeof window !== "undefined" &&
      window.location.pathname === "/login" &&
      !isNativePlatform() &&
      isMultiDomainRoutingEnabled();
    const payload: { phone: string; code: string; deferLocalToken?: boolean } & OtpRoutingContext = {
      phone: targetPhone,
      code: code.trim(),
      ...(resolvedRouting.requestedApp ? { requestedApp: resolvedRouting.requestedApp } : {}),
      ...(resolvedRouting.redirectPath ? { redirectPath: resolvedRouting.redirectPath } : {}),
      ...(resolvedRouting.currentOrigin ? { currentOrigin: resolvedRouting.currentOrigin } : {}),
      ...(shouldDeferToken ? { deferLocalToken: true } : {}),
    };
    const result = await httpsCallable<
      typeof payload,
      {
        token: string;
        isNewUser: boolean;
        profileComplete?: boolean;
        role?: string;
        roles?: string[];
        destination?: OtpDestinationInfo;
      }
    >(
      firebaseFunctions,
      "verifyMobileOtp",
    )(payload);
    pendingOtpDestination = result.data.destination ?? null;
    const canDeferLocalSignIn =
      typeof window !== "undefined" &&
      window.location.pathname === "/login" &&
      !isNativePlatform() &&
      isMultiDomainRoutingEnabled() &&
      Boolean(result.data.destination?.callbackUrl);
    const user = canDeferLocalSignIn
      ? (firebaseAuth!.currentUser as User)
      : (await signInWithCustomToken(firebaseAuth!, result.data.token)).user;
    markPhoneVerified(targetPhone, { skipFirestoreSync: true });
    if (!canDeferLocalSignIn && user?.uid) {
      const normalizedPhone = normalizeIndianMobile(targetPhone);
      let profileComplete: boolean;
      let hydratedDoc: Record<string, unknown> | undefined;
      if (typeof result.data.profileComplete === "boolean") {
        profileComplete = result.data.profileComplete;
      } else if (firestore) {
        const snap = await Promise.resolve(getDoc(doc(firestore, "users", user.uid))).catch(
          () => null,
        );
        hydratedDoc =
          snap && typeof snap.exists === "function" && snap.exists()
            ? (snap.data() as Record<string, unknown>)
            : undefined;
        profileComplete = hydratedDoc
          ? hydratedDoc.profileComplete !== false
          : !result.data.isNewUser;
      } else {
        profileComplete = !result.data.isNewUser;
      }
      const resolvedRoles = (
        Array.isArray(result.data.roles)
          ? result.data.roles
          : result.data.role
            ? [result.data.role]
            : ["guest"]
      ) as UserRole[];
      seedLocalLoginSession({
        uid: user.uid,
        roles: resolvedRoles,
        profileComplete,
        isNewUser: result.data.isNewUser,
        ...(normalizedPhone ? { verifiedPhones: [normalizedPhone] } : {}),
        profileData: {
          displayName:
            typeof hydratedDoc?.displayName === "string" ? hydratedDoc.displayName : undefined,
          mobileNumber: targetPhone,
          profileComplete,
          ...(normalizedPhone ? { verifiedPhones: [normalizedPhone] } : {}),
        },
      });
    }
    pendingMobileOtpPhone = null;
    return user;
  }
  if (isNativePlatform()) {
    required();
    const user = await confirmPhoneOtpNative(firebaseAuth!, code);
    if (user.phoneNumber) markPhoneVerified(user.phoneNumber, { skipFirestoreSync: true });
    await createUserDocument(user, displayName);
    return user;
  }
  if (!phoneConfirmation) throw new Error("Request a new verification code before continuing.");
  const credential = await phoneConfirmation.confirm(code);
  if (credential.user.phoneNumber) {
    markPhoneVerified(credential.user.phoneNumber, { skipFirestoreSync: true });
  }
  await createUserDocument(credential.user, displayName);
  phoneConfirmation = null;
  phoneVerifier?.clear();
  phoneVerifier = null;
  return credential.user;
}
export async function resetPassword(email: string) {
  required();
  await sendPasswordResetEmail(firebaseAuth!, email);
}
const EMAIL_VERIFICATION_COOLDOWN_MS = 60_000;
let lastVerificationEmailSentAtMs = 0;

export function getVerificationCooldownRemainingSec(): number {
  const remaining = EMAIL_VERIFICATION_COOLDOWN_MS - (Date.now() - lastVerificationEmailSentAtMs);
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export async function sendVerification() {
  required();
  const user = firebaseAuth!.currentUser;
  if (!user) throw new Error("Sign in before requesting verification.");
  if (!user.email) throw new Error("Add an email address before requesting verification.");
  if (user.emailVerified) {
    throw new Error("Your email address is already verified.");
  }
  const cooldown = getVerificationCooldownRemainingSec();
  if (cooldown > 0) {
    throw new Error(`Please wait ${cooldown}s before requesting another verification email.`);
  }
  await sendEmailVerification(user);
  lastVerificationEmailSentAtMs = Date.now();
}

export async function requestEmailChangeVerification(newEmail: string) {
  required();
  const user = firebaseAuth!.currentUser;
  if (!user) throw new Error("Sign in before updating your email address.");
  const trimmed = newEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new Error("Enter a valid email address.");
  }
  if (user.email && user.email.trim().toLowerCase() === trimmed) {
    throw new Error("Enter a different email address than your current one.");
  }
  const cooldown = getVerificationCooldownRemainingSec();
  if (cooldown > 0) {
    throw new Error(`Please wait ${cooldown}s before requesting another verification email.`);
  }
  await verifyBeforeUpdateEmail(user, trimmed);
  lastVerificationEmailSentAtMs = Date.now();
}

export async function refreshEmailVerificationStatus(): Promise<{
  email: string;
  emailVerified: boolean;
}> {
  required();
  const user = firebaseAuth!.currentUser;
  if (!user) throw new Error("Sign in before checking verification status.");
  await user.reload();
  await user.getIdToken(true);
  if (firebaseFunctions) {
    const result = await httpsCallable<
      Record<string, never>,
      { email: string; emailVerified: boolean }
    >(
      firebaseFunctions,
      "syncEmailVerificationStatus",
    )({});
    return result.data;
  }
  return {
    email: user.email ?? "",
    emailVerified: Boolean(user.email) && user.emailVerified === true,
  };
}
export async function signOutUser() {
  required();
  setSigningOut(true);
  clearLocalLoginSession();
  clearAccountVerifiedPhones({ clearStorage: true });
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem("stayco_has_supervisor");
      sessionStorage.removeItem("stayco_staff_name");
    } catch {
      // ignore storage errors
    }
  }
  await unregisterNativePushNotifications(firebaseAuth!.currentUser?.uid, firestore);
  await signOutNative();
  await signOut(firebaseAuth!);
  if (typeof window !== "undefined") {
    window.setTimeout(() => setSigningOut(false), 100);
  } else {
    setSigningOut(false);
  }
}
export async function getProfileDetails(): Promise<
  Partial<ProfileDetails> & {
    guestRecordId?: string;
    hostRecordId?: string;
    ownerRecordId?: string;
    staffRecordId?: string;
    role?: string;
  }
> {
  required();
  const user = firebaseAuth!.currentUser;
  if (!user) throw new Error("Sign in before viewing your profile.");
  const profile = await getDoc(doc(firestore!, "users", user.uid));
  if (!profile.exists()) return {};
  const data = profile.data();
  let ownerRecordId = typeof data.ownerRecordId === "string" ? data.ownerRecordId : undefined;
  let hostRecordId = typeof data.hostRecordId === "string" ? data.hostRecordId : undefined;
  if (!ownerRecordId && !hostRecordId) {
    try {
      const ownerSnap = await getDoc(doc(firestore!, "owners", user.uid));
      if (ownerSnap.exists()) {
        const ownerData = ownerSnap.data();
        if (typeof ownerData.ownerRecordId === "string") ownerRecordId = ownerData.ownerRecordId;
        if (typeof ownerData.hostRecordId === "string") hostRecordId = ownerData.hostRecordId;
      }
    } catch {
      // Non-owners may not have read access to owners/{uid}
    }
  }
  return {
    guestRecordId: typeof data.guestRecordId === "string" ? data.guestRecordId : undefined,
    hostRecordId,
    ownerRecordId,
    staffRecordId: typeof data.staffRecordId === "string" ? data.staffRecordId : undefined,
    role: typeof data.role === "string" ? data.role : undefined,
    displayName: typeof data.displayName === "string" ? data.displayName : undefined,
    dateOfBirth: typeof data.dateOfBirth === "string" ? data.dateOfBirth : "",
    mobileNumber: typeof data.mobileNumber === "string" ? data.mobileNumber : "",
    alternateMobileNumber:
      typeof data.alternateMobileNumber === "string" ? data.alternateMobileNumber : "",
    preferredContactMethod:
      data.preferredContactMethod === "mobile" ||
      data.preferredContactMethod === "alternative_mobile"
        ? data.preferredContactMethod
        : "email",
    interests: Array.isArray(data.interests)
      ? data.interests.filter((interest): interest is string => typeof interest === "string")
      : [],
  };
}
export async function saveProfile(profile: ProfileDetails) {
  required();
  const user = firebaseAuth!.currentUser;
  if (!user) throw new Error("Sign in before editing your profile.");
  const verifiedList = getAllKnownVerifiedPhones(profile.mobileNumber).slice(-10);
  if (profile.mobileNumber) {
    markPhoneVerified(profile.mobileNumber, { skipFirestoreSync: true });
  }
  await updateProfile(user, { displayName: profile.displayName });
  const userRef = doc(firestore!, "users", user.uid);
  const existing = await getDoc(userRef).catch(() => null);
  const corePayload = {
    displayName: profile.displayName.trim(),
    dateOfBirth: profile.dateOfBirth,
    mobileNumber: profile.mobileNumber.trim(),
    alternateMobileNumber: profile.alternateMobileNumber.trim(),
    preferredContactMethod: profile.preferredContactMethod,
    interests: profile.interests,
    profileComplete: true,
    updatedAt: serverTimestamp(),
  };
  const payload = {
    ...corePayload,
    ...(verifiedList.length ? { verifiedPhones: verifiedList } : {}),
  };

  if (existing && !existing.exists()) {
    await setDoc(userRef, {
      email: user.email ?? "",
      photoURL: user.photoURL ?? null,
      role: "guest",
      ...payload,
      createdAt: serverTimestamp(),
    });
    clearLocalLoginSession();
    return;
  }

  try {
    await setDoc(userRef, payload, { merge: true });
    clearLocalLoginSession();
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
    if (code === "permission-denied" && verifiedList.length > 0) {
      await setDoc(userRef, corePayload, { merge: true });
      clearLocalLoginSession();
      return;
    }
    throw error;
  }
}
