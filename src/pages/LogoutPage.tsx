import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { firebaseAuth, firestore } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { signOutNative, unregisterNativePushNotifications } from "@/platform";
import { toast } from "sonner";

export function LogoutPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const reason = params.get("reason");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("stayco_has_supervisor");
          sessionStorage.removeItem("stayco_staff_name");
        }
        if (firebaseAuth) {
          await unregisterNativePushNotifications(firebaseAuth.currentUser?.uid, firestore);
          await signOutNative();
          if (firebaseAuth.currentUser) {
            await signOut(firebaseAuth);
          }
        }
      } catch {
        // ignore cleanup failures
      } finally {
        if (active) {
          if (reason === "signed_out") {
            toast.success("You have been signed out.");
            navigate("/login", { replace: true });
            return;
          }
          navigate("/", { replace: true });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [navigate, reason]);

  return (
    <section className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#1b2e4b]" />
        <p className="text-xs font-semibold text-slate-600">Signing out of StayCo...</p>
      </div>
    </section>
  );
}

export default LogoutPage;
