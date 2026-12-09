import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  type ConfirmationResult,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  signInWithPopup,
  signInWithPhoneNumber,
  signOut,
  updateProfile,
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
// Phone OTP remains a provider capability for a later configured rollout.
export const supportedAuthMethods: AuthMethod[] = isGoogleAuthEnabled
  ? ["email", "google"]
  : ["email"];
let phoneConfirmation: ConfirmationResult | null = null;
let phoneVerifier: RecaptchaVerifier | null = null;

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
  const authMessages: Record<string, string> = {
    "auth/invalid-credential":
      "That email or password is not recognised. If you signed up with Google, continue with Google instead.",
    "auth/invalid-login-credentials":
      "That email or password is not recognised. If you signed up with Google, continue with Google instead.",
    "auth/user-not-found": "That email or password is not recognised.",
    "auth/wrong-password": "That email or password is not recognised.",
    "auth/user-disabled": "This account has been suspended. Please contact StayCo support.",
    "auth/network-request-failed":
      "We could not reach the sign-in service. Check your connection and try again.",
    "auth/operation-not-allowed":
      "Firebase rejected phone sign-in. Confirm Phone Authentication is enabled and India (+91) is allowed in the SMS region policy.",
    "auth/invalid-phone-number":
      "Enter a valid mobile number with its country code, for example +91 79937 56362.",
    "auth/quota-exceeded":
      "SMS sign-in has reached its limit. Please wait and try again later.",
    "auth/captcha-check-failed":
      "The security check could not be completed. Refresh the page and try again.",
    "auth/invalid-app-credential":
      "Firebase could not verify this browser for SMS sign-in. Refresh the page and try again.",
    "auth/missing-app-credential":
      "The SMS security check did not load. Refresh the page and try again.",
    "auth/app-not-authorized":
      "This staging website is not authorised for phone sign-in. Add its domain in Firebase Authentication settings.",
    "auth/recaptcha-not-enabled":
      "Phone sign-in needs reCAPTCHA enabled in the staging Firebase project.",
    "auth/internal-error":
      "Firebase could not start SMS verification. In staging, enable the Phone provider under Authentication → Sign-in method, then confirm stayo-staging.web.app is an authorised domain.",
    "auth/missing-phone-number":
      "Enter a valid mobile number with its country code.",
    "auth/unauthorized-domain":
      "This website is not authorised for Firebase sign-in. Please contact StayCo support.",
    "auth/invalid-api-key":
      "The sign-in service configuration is invalid. Please contact StayCo support.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
  };
  if (authMessages[code]) return authMessages[code];
  const functionMessages: Record<string, string> = {
    "functions/permission-denied": "You do not have permission to assign this staff role.",
    "functions/failed-precondition": "This staff action cannot be completed in the current state.",
    "functions/internal":
      "The secure server action could not be completed. Please try again or check the Firebase Functions deployment.",
  };
  if (functionMessages[code]) return functionMessages[code];
  if (error instanceof FirebaseError) {
    const messages: Record<string, string> = {
      "auth/email-already-in-use": "An account already uses this email address.",
      "auth/invalid-email": "Enter a valid email address.",
      "auth/weak-password": "Choose a stronger password.",
      "auth/popup-closed-by-user": "Google sign-in was closed before it completed.",
      "functions/permission-denied": "You do not have permission to assign this staff role.",
    };
    return messages[error.code] ?? "We could not complete that request. Please try again.";
  }
  return error instanceof Error ? error.message : "We could not complete that request.";
}
async function createUserDocument(user: User, displayName?: string) {
  required();
  const userRef = doc(firestore!, "users", user.uid);
  const existing = await getDoc(userRef);
  await setDoc(
    userRef,
    {
      email: user.email ?? "",
      ...(user.phoneNumber ? { mobileNumber: user.phoneNumber } : {}),
      displayName: displayName ?? user.displayName ?? "Guest",
      photoURL: user.photoURL ?? null,
      status: "active",
      emailVerified: user.emailVerified,
      updatedAt: serverTimestamp(),
      ...(!existing.exists()
        ? { role: "guest", profileComplete: false, createdAt: serverTimestamp() }
        : {}),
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
export async function verifyEmailOtp(email: string, code: string) {
  required();
  if (!firebaseFunctions) throw new Error("Firebase Functions are not configured.");
  const result = await httpsCallable<
    { email: string; code: string },
    { token: string; isNewUser: boolean; role?: string }
  >(
    firebaseFunctions,
    "verifyEmailOtp",
  )({ email: email.trim(), code: code.trim() });
  const user = (await signInWithCustomToken(firebaseAuth!, result.data.token)).user;
  return { user, isNewUser: result.data.isNewUser, role: result.data.role };
}
export async function signInWithGoogle() {
  required();
  if (!isGoogleAuthEnabled) throw new Error("Google sign-in is not enabled for this environment.");
  const user = isNativePlatform()
    ? await signInWithGoogleNative(firebaseAuth!)
    : (await signInWithPopup(firebaseAuth!, new GoogleAuthProvider())).user;
  await createUserDocument(user);
  return user;
}
export async function sendPhoneSignUpCode(
  phoneNumber: string,
  containerId: string,
): Promise<"code_sent" | "auto_signed_in"> {
  required();
  if (!isPhoneAuthEnabled)
    throw new Error("Mobile sign-in is not configured for this environment.");
  if (isNativePlatform()) {
    const outcome = await sendPhoneOtpNative(firebaseAuth!, phoneNumber);
    if (outcome.status === "auto_signed_in") {
      await createUserDocument(outcome.user);
      return "auto_signed_in";
    }
    return "code_sent";
  }
  try {
    phoneVerifier?.clear();
  } catch {
    // ignore stale verifier clear error
  }
  const container = typeof document !== "undefined" ? document.getElementById(containerId) : null;
  if (container) container.replaceChildren();
  phoneVerifier = new RecaptchaVerifier(firebaseAuth!, containerId, { size: "invisible" });
  try {
    await phoneVerifier.render();
    phoneConfirmation = await Promise.race([
      signInWithPhoneNumber(firebaseAuth!, phoneNumber, phoneVerifier),
      new Promise<never>((_, reject) =>
        window.setTimeout(
          () => reject(new Error("Mobile verification took too long to start. Try again.")),
          30_000,
        ),
      ),
    ]);
    return "code_sent";
  } catch (error) {
    try {
      phoneVerifier.clear();
    } catch {
      // ignore clear error
    }
    if (container) container.replaceChildren();
    phoneVerifier = null;
    phoneConfirmation = null;
    throw error;
  }
}
export async function confirmPhoneSignUp(code: string, displayName?: string) {
  if (isNativePlatform()) {
    required();
    const user = await confirmPhoneOtpNative(firebaseAuth!, code);
    await createUserDocument(user, displayName);
    return user;
  }
  if (!phoneConfirmation) throw new Error("Request a new verification code before continuing.");
  const credential = await phoneConfirmation.confirm(code);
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
export async function sendVerification() {
  required();
  if (!firebaseAuth!.currentUser) throw new Error("Sign in before requesting verification.");
  await sendEmailVerification(firebaseAuth!.currentUser);
}
export async function signOutUser() {
  required();
  await unregisterNativePushNotifications();
  await signOutNative();
  await signOut(firebaseAuth!);
}
export async function getProfileDetails(): Promise<
  Partial<ProfileDetails> & { guestRecordId?: string; staffRecordId?: string; role?: string }
> {
  required();
  const user = firebaseAuth!.currentUser;
  if (!user) throw new Error("Sign in before viewing your profile.");
  const profile = await getDoc(doc(firestore!, "users", user.uid));
  if (!profile.exists()) return {};
  const data = profile.data();
  return {
    guestRecordId: typeof data.guestRecordId === "string" ? data.guestRecordId : undefined,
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
  await updateProfile(user, { displayName: profile.displayName });
  await setDoc(
    doc(firestore!, "users", user.uid),
    {
      ...profile,
      profileComplete: true,
      emailVerified: user.emailVerified,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
