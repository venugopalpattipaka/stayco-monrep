import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { Modal } from "./Modal";
import { MapPin, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

export default function HostLocationDetails({
  propertyId,
  publicLocation = "",
  transportDetails = "",
}: {
  propertyId: string;
  publicLocation?: string;
  transportDetails?: string;
}) {
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState("");
  const [transport, setTransport] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return (
    <>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        onClick={() => {
          setLocation(publicLocation);
          setTransport(transportDetails);
          setError("");
          setSaved(false);
          setOpen(true);
        }}
      >
        <MapPin className="h-3.5 w-3.5 text-slate-400" />
        <span>Edit location &amp; transport</span>
      </button>
      {saved && (
        <span role="status" className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Location details saved
        </span>
      )}
      {open && (
        <Modal
          title="Location & transport details"
          description="These details appear publicly below your property's map. Share clear directions for arriving guests."
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setError("");
              try {
                if (!firestore) throw new Error("Property service is unavailable.");
                await updateDoc(doc(firestore, "properties", propertyId), {
                  publicLocation: location.trim(),
                  transportDetails: transport.trim(),
                  updatedAt: serverTimestamp(),
                });
                setOpen(false);
                setSaved(true);
              } catch (reason) {
                setError(
                  reason instanceof Error ? reason.message : "Could not save location details.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy} className="space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Public location / landmark
                <textarea
                  rows={2}
                  maxLength={500}
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-900 placeholder-slate-400 font-normal outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  placeholder="Area or nearby landmark (e.g. Next to Candolim Church)"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Transport & driving details
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={transport}
                  onChange={(event) => setTransport(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-900 placeholder-slate-400 font-normal outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  placeholder="For example: 45 minutes from Dabolim Airport, taxi pickup recommended."
                />
              </label>
              <p className="text-[11px] text-slate-500">
                Leave a field blank to restore its default text. Double check route descriptions before saving.
              </p>
              <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{busy ? "Saving..." : "Save details"}</span>
                </button>
              </div>
            </fieldset>
            {error && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
