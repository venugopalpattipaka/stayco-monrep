import { useAuth } from "@/features/auth/AuthProvider";
import { listOwnerApplications } from "@/services/ownerService";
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

    void listOwnerApplications(user.uid)
      .then((applications) => setHasHostApplication(applications.length > 0))
      .catch(() => setHasHostApplication(false));
  }, [hasStaffAccess, hasOwnerAccess, user]);

  return !hasStaffAccess && (hasOwnerAccess || hasHostApplication);
}
