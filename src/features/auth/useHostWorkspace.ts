import { useAuth } from "@/features/auth/AuthProvider";
import { isStaffRole } from "@/lib/roles";
import { useEffect, useState } from "react";

export function useHostWorkspace() {
  const { user, roles } = useAuth();
  const hasOwnerAccess = roles.includes("owner");
  const hasStaffAccess = roles.some(isStaffRole);
  const [hasHostApplication, setHasHostApplication] = useState(false);

  useEffect(() => {
    if (!user || hasOwnerAccess || hasStaffAccess) {
      setHasHostApplication(false);
      return;
    }

    let cancelled = false;
    void import("@/services/ownerService")
      .then(({ listOwnerApplications }) => listOwnerApplications(user.uid))
      .then((applications) => {
        if (!cancelled) setHasHostApplication(applications.length > 0);
      })
      .catch(() => {
        if (!cancelled) setHasHostApplication(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasStaffAccess, hasOwnerAccess, user]);

  return !hasStaffAccess && (hasOwnerAccess || hasHostApplication);
}
