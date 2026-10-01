import { ErrorState } from "@/components/ErrorState";
import { useNavigate, useRouteError } from "react-router-dom";

export function RouteErrorPage() {
  const error = useRouteError();
  const navigate = useNavigate();
  const description =
    error instanceof Error ? error.message : "An unexpected routing error occurred.";

  return (
    <main className="min-h-screen bg-[var(--color-page)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <ErrorState
          title="We couldn't load that page"
          description={description}
          onRetry={() => navigate("/")}
        />
      </div>
    </main>
  );
}
