import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import UnitBookingControl from "./UnitBookingControl";
import UnitInventorySetup from "./UnitInventorySetup";
import UnitDetailsEditor from "./UnitDetailsEditor";
import UnitDetailsModal from "./UnitDetailsModal";
import { useAuth } from "@/features/auth/AuthProvider";
import { projectUnitDetails, type UnitDetails } from "../../functions/src/domain/unitDetails";

export default function IndividualUnitControls({
  propertyId,
  admin = false,
  previews = [],
}: {
  propertyId: string;
  admin?: boolean;
  previews?: {
    name: string;
    quantity?: number;
    maxGuests: number;
    bedrooms?: number;
    bathrooms?: number;
    pricePerNight: number;
  }[];
}) {
  const { role } = useAuth();
  const [units, setUnits] = useState<
    {
      id: string;
      name: string;
      status: string;
      quantity: number;
      maxGuests: number | null;
      details: UnitDetails;
      version: number;
    }[]
  >([]);
  const [viewing, setViewing] = useState<UnitDetails | null>(null);
  const [editing, setEditing] = useState<(typeof units)[number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    setUnits([]);
    setLoading(true);
    setError("");
    if (!firestore) {
      setError("Firebase is not configured.");
      setLoading(false);
      return;
    }
    return onSnapshot(
      query(collection(firestore, "propertyUnits"), where("propertyId", "==", propertyId)),
      (snapshot) => {
        setUnits(
          snapshot.docs.map((doc) => {
            const name = String(doc.get("name") ?? "Unit");
            const submittedQuantity = previews.find((item) => item.name === name)?.quantity;
            const storedQuantity =
              typeof doc.get("quantity") === "number" ? (doc.get("quantity") as number) : 1;
            const quantity =
              typeof submittedQuantity === "number" && submittedQuantity > 0
                ? submittedQuantity
                : storedQuantity;
            return {
              id: doc.id,
              name,
              status: String(doc.get("status")),
              quantity,
              maxGuests: typeof doc.get("maxGuests") === "number" ? doc.get("maxGuests") : null,
              details: { ...projectUnitDetails(doc.data()), quantity },
              version: Number(doc.get("detailsVersion") ?? 0),
            };
          }),
        );
        setLoading(false);
      },
      () => {
        setError("Could not load unit booking controls. Please reload to retry.");
        setLoading(false);
      },
    );
  }, [propertyId, previews]);
  return (
    <div className="mt-4 space-y-3">
      {viewing && <UnitDetailsModal details={viewing} onClose={() => setViewing(null)} />}
      {editing && (
        <UnitDetailsEditor
          propertyId={propertyId}
          unitId={editing.id}
          initial={editing.details}
          version={editing.version}
          onClose={() => setEditing(null)}
        />
      )}
      {admin && !loading && !error && !units.length && previews.length > 0 && (
        <UnitInventorySetup propertyId={propertyId} />
      )}
      {loading && (
        <p role="status" className="text-sm">
          Loading unit controls...
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {!loading && !error && !units.length && (
        <p className="text-xs text-[var(--color-muted-text)]">
          Submitted units need inventory setup before individual booking controls become available.
        </p>
      )}
      {!loading &&
        !error &&
        !units.length &&
        previews.map((unit, index) => (
          <div key={index} className="rounded-xl border border-[var(--color-border)] p-4">
            <h4 className="font-semibold">{unit.name}</h4>
            <p className="mt-2 text-sm">
              {unit.quantity ?? 1} quantity · {unit.maxGuests} guests · {unit.bedrooms ?? 0}{" "}
              bedrooms · {unit.bathrooms ?? 0} bathrooms
            </p>
            <p className="mt-2 text-sm font-semibold">
              INR {unit.pricePerNight.toLocaleString("en-IN")} / night
            </p>
            <button
              type="button"
              disabled
              className="mt-3 rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-white opacity-50"
            >
              Enable unit booking
            </button>
            <p className="mt-2 text-xs">Inventory setup and admin activation required.</p>
          </div>
        ))}
      {units.map((unit) => (
        <div
          key={unit.id}
          className="min-w-0 rounded-2xl border border-[var(--color-border)] bg-white p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h4 className="font-semibold text-[var(--color-navy)]">{unit.name}</h4>
              <p className="mt-1 text-xs">Status: {unit.status}</p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
              {["available", "maintenance"].includes(unit.status) && (
                <UnitBookingControl
                  compact
                  key={`${unit.id}:${unit.status}`}
                  propertyId={propertyId}
                  unitId={unit.id}
                  enabled={unit.status === "available"}
                  admin={admin}
                />
              )}
              {(!admin || role === "super_admin") && (
                <button
                  type="button"
                  onClick={() => setEditing(unit)}
                  className="focus-ring rounded-full border border-[var(--color-border)] px-4 py-2 text-sm font-semibold"
                >
                  Edit details & photos
                </button>
              )}
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-y-4 sm:grid-cols-5">
            {[
              ["Quantity", unit.quantity],
              ["Guests", unit.maxGuests ?? "Not specified"],
              ["Bedrooms", unit.details.bedrooms],
              ["Beds", unit.details.bedDescription || "Not specified"],
              ["Bathrooms", unit.details.bathrooms],
            ].map(([label, value]) => (
              <div
                key={label}
                className="min-w-0 border-l border-[var(--color-border)] px-3 first:border-l-0"
              >
                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted-text)]">
                  {label}
                </dt>
                <dd className="mt-2 break-words text-sm font-semibold text-[var(--color-navy)]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {unit.details.description && (
            <p className="mt-5 line-clamp-3 text-sm leading-6 text-[var(--color-muted-text)]">
              {unit.details.description}
            </p>
          )}
          {unit.details.images.length ? (
            <div
              className="mt-5 flex gap-3 overflow-x-auto pb-2"
              aria-label={`${unit.name} photos`}
            >
              {unit.details.images.map((url, index) => (
                <button
                  key={`${url}:${index}`}
                  type="button"
                  onClick={() =>
                    setViewing({
                      ...unit.details,
                      images: [url, ...unit.details.images.filter((_, i) => i !== index)],
                    })
                  }
                  aria-label={`View ${unit.name} photo ${index + 1}`}
                  className="focus-ring shrink-0 overflow-hidden rounded-xl border border-[var(--color-border)]"
                >
                  <img
                    src={url}
                    alt={`${unit.name} photo ${index + 1}`}
                    className="h-20 w-24 object-cover sm:h-24 sm:w-28"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-5 rounded-xl bg-[var(--color-surface)] px-4 py-5 text-sm text-[var(--color-muted-text)]">
              No unit photos yet. Add photos using Edit details & photos.
            </p>
          )}
          {!["available", "maintenance"].includes(unit.status) && (
            <p className="mt-3 text-xs">This unit requires review before booking can resume.</p>
          )}
        </div>
      ))}
    </div>
  );
}
