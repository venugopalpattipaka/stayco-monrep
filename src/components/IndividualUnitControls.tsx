import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import UnitBookingControl from "./UnitBookingControl";
import UnitInventorySetup from "./UnitInventorySetup";
import UnitDetailsEditor from "./UnitDetailsEditor";
import UnitDetailsModal from "./UnitDetailsModal";
import { useAuth } from "@/features/auth/AuthProvider";
import { projectUnitDetails, type UnitDetails } from "../../functions/src/domain/unitDetails";
import { Bath, Bed, Building2, Pencil, Users } from "lucide-react";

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
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs transition hover:border-slate-300"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-base text-[var(--color-navy)]">{unit.name}</h4>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    unit.status === "available"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      unit.status === "available" ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  <span>{unit.status === "available" ? "Active for booking" : "Bookings paused"}</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 font-medium">
                {unit.quantity} {unit.quantity === 1 ? "unit" : "units"} configured
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                  className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
                >
                  <Pencil className="size-3.5 text-slate-400" aria-hidden="true" />
                  <span>Edit details & photos</span>
                </button>
              )}
            </div>
          </div>

          {/* Key Specs Pills - Clean, responsive, never squishing */}
          <div className="mt-3.5 flex flex-wrap gap-2 text-xs text-slate-700 font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
              <Users className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>Sleeps <strong>{unit.maxGuests ?? 2}</strong> guests</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
              <Bed className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span><strong>{unit.details.bedrooms}</strong> {unit.details.bedrooms === 1 ? "bed" : "beds"}{unit.details.bedDescription ? ` (${unit.details.bedDescription})` : ""}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
              <Bath className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span><strong>{unit.details.bathrooms}</strong> {unit.details.bathrooms === 1 ? "bath" : "baths"}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
              <Building2 className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>Quantity: <strong>{unit.quantity}</strong></span>
            </span>
          </div>

          {unit.details.description && (
            <p className="mt-3 text-xs leading-relaxed text-slate-600 line-clamp-2">
              {unit.details.description}
            </p>
          )}

          {unit.details.images.length > 0 ? (
            <div className="mt-3 pt-3 border-t border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Unit Photos ({unit.details.images.length})
              </p>
              <div
                className="flex gap-2.5 overflow-x-auto pb-1"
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
                    className="focus-ring group relative shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 hover:border-[#1b2e4b] transition cursor-pointer"
                  >
                    <img
                      src={url}
                      alt={`${unit.name} photo ${index + 1}`}
                      className="h-16 w-20 sm:h-20 sm:w-24 object-cover transition group-hover:scale-105"
                      loading="lazy"
                    />
                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              No unit photos yet. Add photos using Edit details & photos.
            </p>
          )}
          {!["available", "maintenance"].includes(unit.status) && (
            <p className="mt-2 text-xs text-amber-700 font-medium">
              This unit requires review before booking can resume.
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
