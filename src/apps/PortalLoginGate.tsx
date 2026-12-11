import { lazy, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { buildEntryLoginUrl, isMultiDomainRoutingEnabled, type AppKey } from "@/lib/domainConfig";
import { isNativePlatform } from "@/platform";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";

const LoginPage = lazy(() => import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })));

export function PortalLoginGate({ app }: { app: Exclude<AppKey, "guest"> }) {
  const [params] = useSearchParams();
  const redirect = params.get("redirect") || "/";
  const shouldForwardToEntry = !isNativePlatform() && isMultiDomainRoutingEnabled();

  useEffect(() => {
    if (shouldForwardToEntry) {
      window.location.replace(buildEntryLoginUrl(app, redirect));
    }
  }, [app, redirect, shouldForwardToEntry]);

  if (shouldForwardToEntry) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <LoadingSkeleton className="h-64" />
      </section>
    );
  }

  return <LoginPage />;
}

export default PortalLoginGate;
