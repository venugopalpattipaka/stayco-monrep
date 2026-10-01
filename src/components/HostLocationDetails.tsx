import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { Modal } from "./Modal";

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
        className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold"
        onClick={() => {
          setLocation(publicLocation);
          setTransport(transportDetails);
          setError("");
          setSaved(false);
          setOpen(true);
        }}
      >
        Edit location &amp; transport
      </button>
      {saved && (
        <span role="status" className="text-sm text-green-700">
          Location details saved
        </span>
      )}
      {open && (
        <Modal
          title="Location & transport"
          description="These details appear publicly below your property's map. Share only information you want all visitors to see."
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
              <label className="block text-sm font-semibold">
                Public location / landmark
                <textarea
                  rows={2}
                  maxLength={500}
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  className="focus-ring mt-1 w-full rounded-lg border p-3 font-normal"
                  placeholder="Area or nearby landmark"
                />
              </label>
              <label className="block text-sm font-semibold">
                Transport details
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={transport}
                  onChange={(event) => setTransport(event.target.value)}
                  className="focus-ring mt-1 w-full rounded-lg border p-3 font-normal"
                  placeholder="For example: 10 km from the central bus station"
                />
              </label>
              <p className="text-xs text-[var(--color-muted-text)]">
                Leave a field blank to restore its default text. Check distances before publishing.
              </p>
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="focus-ring rounded-full border px-4 py-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="focus-ring rounded-full bg-[var(--color-navy)] px-4 py-2 !text-white"
                >
                  {busy ? "Saving..." : "Save details"}
                </button>
              </div>
            </fieldset>
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {error}
              </p>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
