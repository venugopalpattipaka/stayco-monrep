import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import {
  GoogleAuthProvider,
  PhoneAuthProvider,
  signInWithCredential,
  type Auth,
  type User,
} from "firebase/auth";
import { isNativePlatform } from "./runtime";

let activeVerificationId: string | null = null;

/**
 * Native Google Sign-In adapter.
 * Uses native Android Credential Manager / iOS Google Sign-In SDK so it works reliably
 * without WebView popup blocks, then bridges the ID token into the JS Firebase Auth SDK.
 */
export async function signInWithGoogleNative(auth: Auth): Promise<User> {
  const result = await FirebaseAuthentication.signInWithGoogle({
    skipNativeAuth: true,
  });
  const idToken = result.credential?.idToken;
  const accessToken = result.credential?.accessToken;
  if (!idToken && !accessToken) {
    throw new Error("Google sign-in did not return an authentication credential.");
  }
  const credential = GoogleAuthProvider.credential(idToken ?? null, accessToken ?? null);
  const signedIn = await signInWithCredential(auth, credential);
  return signedIn.user;
}

export type NativePhoneOtpOutcome =
  | { status: "code_sent" }
  | { status: "auto_signed_in"; user: User };

/**
 * Starts native Phone OTP verification on iOS/Android without web RecaptchaVerifier.
 */
export async function sendPhoneOtpNative(
  auth: Auth,
  phoneNumber: string,
): Promise<NativePhoneOtpOutcome> {
  activeVerificationId = null;

  return new Promise<NativePhoneOtpOutcome>((resolve, reject) => {
    let settled = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const cleanup = () => {
      for (const h of handles) {
        void h.remove().catch(() => undefined);
      }
    };
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error("Mobile verification took too long to start. Try again."));
      }
    }, 30_000);

    void Promise.all([
      FirebaseAuthentication.addListener("phoneCodeSent", (event) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        activeVerificationId = event.verificationId;
        cleanup();
        resolve({ status: "code_sent" });
      }),
      FirebaseAuthentication.addListener("phoneVerificationCompleted", async (event) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        try {
          if (auth.currentUser) {
            resolve({ status: "auto_signed_in", user: auth.currentUser });
            return;
          }
          const smsCode = (event as { smsCode?: string })?.smsCode;
          const verId =
            (event as { verificationId?: string })?.verificationId || activeVerificationId;
          if (verId && smsCode) {
            const cred = PhoneAuthProvider.credential(verId, smsCode);
            const signedIn = await signInWithCredential(auth, cred);
            resolve({ status: "auto_signed_in", user: signedIn.user });
            return;
          }
          reject(new Error("Verification completed on device. Enter the code or retry sign-in."));
        } catch (err) {
          reject(err);
        }
      }),
      FirebaseAuthentication.addListener("phoneVerificationFailed", (event) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        reject(new Error(event.message || "Phone verification failed."));
      }),
    ])
      .then((registered) => {
        handles.push(...registered);
        return FirebaseAuthentication.signInWithPhoneNumber({
          phoneNumber,
          skipNativeAuth: true,
        });
      })
      .catch((error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        reject(error);
      });
  });
}

/**
 * Confirms the 6-digit SMS OTP on native mobile and bridges into Firebase JS Auth.
 */
export async function confirmPhoneOtpNative(auth: Auth, code: string): Promise<User> {
  if (!activeVerificationId) {
    throw new Error("Request a new verification code before continuing.");
  }
  const verificationId = activeVerificationId;
  try {
    const credential = PhoneAuthProvider.credential(verificationId, code.trim());
    const result = await signInWithCredential(auth, credential);
    activeVerificationId = null;
    return result.user;
  } catch (error) {
    // Fallback via native confirmVerificationCode in case device requires native completion
    const nativeRes = await FirebaseAuthentication.confirmVerificationCode({
      verificationId,
      verificationCode: code.trim(),
    });
    if (nativeRes.credential?.idToken) {
      const cred = PhoneAuthProvider.credential(verificationId, code.trim());
      const signedIn = await signInWithCredential(auth, cred);
      activeVerificationId = null;
      return signedIn.user;
    }
    throw error;
  }
}

/**
 * Signs out of native Google / Firebase providers alongside JS SDK signOut.
 */
export async function signOutNative(): Promise<void> {
  if (!isNativePlatform()) return;
  activeVerificationId = null;
  await FirebaseAuthentication.signOut().catch(() => undefined);
}
