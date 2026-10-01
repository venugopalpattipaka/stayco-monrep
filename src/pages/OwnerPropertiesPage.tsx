import { hostPropertyStatus } from "@/lib/hostPropertyStatus";
import UnitBookingControl from "@/components/UnitBookingControl";
import IndividualUnitControls from "@/components/IndividualUnitControls";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { useAuth } from "@/features/auth/AuthProvider";
import { subscribeOwnerProperties, removeOwnerDraft } from "@/services/ownerService";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { OwnerPropertyDraft } from "@/types/firestore";

export function OwnerPropertiesPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<OwnerPropertyDraft[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    setProperties([]);
    setError("");
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      return subscribeOwnerProperties(
        user.uid,
        (items) => {
          setProperties(items);
          setError("");
          setIsLoading(false);
        },
        (reason) => {
          setError(reason.message || "Could not load properties.");
          setIsLoading(false);
        },
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load properties.");
      setIsLoading(false);
    }
  }, [user?.uid]);
  return (
    <OwnerShell title="My properties">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-amber)]">
            Your properties
          </p>
          <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">
            Manage your properties and track their status. Approved properties are Active; published
            properties are visible to guests.
          </p>
        </div>
        <Link
          to="/host/properties/new"
          className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
        >
          Add another
        </Link>
      </div>
      {error ? (
        <p role="alert" className="mt-5 rounded-xl bg-[var(--color-error-bg)] p-3 text-sm">
          {error}
        </p>
      ) : null}
      <div className="mt-7 overflow-hidden rounded-[28px] border border-[var(--color-border)] bg-white">
        {isLoading ? (
          <p role="status" className="p-5 text-center text-sm text-[var(--color-muted-text)]">
            Loading properties...
          </p>
        ) : error ? null : properties.length ? (
          properties.map((property) => (
            <article
              key={property.id}
              className="grid gap-4 border-b border-[var(--color-border)] p-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_190px] sm:gap-6 sm:p-5"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-amber)]">
                  {hostPropertyStatus(property.status).label}
                </p>
                {property.pendingChangeStatus === "submitted" ? (
                  <p className="mt-1 text-xs font-semibold text-[var(--color-amber)]">
                    Changes under review
                  </p>
                ) : property.pendingChangeStatus === "draft" ? (
                  <p className="mt-1 text-xs text-[var(--color-muted-text)]">
                    Private changes saved
                  </p>
                ) : null}
                <h2 className="mt-1 font-display text-2xl text-[var(--color-navy)]">
                  {property.name || "Untitled property"}
                </h2>
                {(property.hasMultipleUnits || property.inventoryVersion === 2) && (
                  <UnitBookingControl
                    key={`${property.id}:${property.individualUnitBookingEnabled}`}
                    propertyId={property.id}
                    enabled={property.individualUnitBookingEnabled === true}
                    inventoryReady={property.inventoryVersion === 2}
                  />
                )}
                {(property.hasMultipleUnits || property.inventoryVersion === 2) && (
                  <IndividualUnitControls propertyId={property.id} previews={property.units} />
                )}
                <p className="mt-1 text-sm text-[var(--color-muted-text)]">
                  {property.city || "No city yet"}
                  {property.state ? `, ${property.state}` : ""} ·{" "}
                  {property.status === "draft"
                    ? `Step ${Math.min(property.currentStep + 1, 8)} of 8`
                    : hostPropertyStatus(property.status).description}
                </p>
              </div>
              <div className="flex flex-wrap items-start justify-start gap-2 sm:justify-end sm:pt-0">
                <span
                  className={`rounded-full border px-3 py-1 text-center text-xs font-semibold ${hostPropertyStatus(property.status).active ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-navy)]"}`}
                >
                  {hostPropertyStatus(property.status).label}
                </span>
                <Link
                  to={`/host/properties/${property.id}/edit`}
                  className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-center text-sm font-semibold text-[var(--color-navy)]"
                >
                  {property.status === "draft" ? "Continue draft" : "Edit property"}
                </Link>
                {property.status === "draft" ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!window.confirm("Delete this draft permanently?")) return;
                      void removeOwnerDraft(property.id)
                        .then(() =>
                          setProperties((current) =>
                            current.filter((item) => item.id !== property.id),
                          ),
                        )
                        .catch((reason: unknown) =>
                          setError(
                            reason instanceof Error ? reason.message : "Could not delete draft.",
                          ),
                        );
                    }}
                    className="focus-ring rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-700"
                  >
                    Delete draft
                  </button>
                ) : null}
              </div>
            </article>
          ))
        ) : (
          <div className="bg-[var(--color-surface)] p-5 text-center text-sm text-[var(--color-muted-text)]">
            No properties yet. Select “Add another” to start your first submission.
          </div>
        )}
      </div>
    </OwnerShell>
  );
}
