import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { Modal } from "./Modal";

export default function HostHouseRules({
  propertyId,
  rules,
}: {
  propertyId: string;
  rules: string[];
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  return (
    <>
      <button
        type="button"
        className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold"
        onClick={() => {
          setDraft([...rules]);
          setError("");
          setSaved(false);
          setOpen(true);
        }}
      >
        Manage house rules
      </button>
      {saved && (
        <span role="status" className="text-sm text-green-700">
          House rules saved
        </span>
      )}
      {open && (
        <Modal
          title="Manage house rules"
          description="Add, edit or remove rules for this property. Saving an empty list removes all house rules."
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
                  houseRules: draft.map((rule) => rule.trim()).filter(Boolean),
                  updatedAt: serverTimestamp(),
                });
                setOpen(false);
                setSaved(true);
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Could not save house rules.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy} className="space-y-3">
              {!draft.length && (
                <p className="text-sm text-[var(--color-muted-text)]">No house rules added yet.</p>
              )}
              {draft.map((rule, index) => (
                <div key={index} className="flex items-start gap-2">
                  <label className="flex-1 text-sm">
                    Rule {index + 1}
                    <textarea
                      maxLength={500}
                      rows={2}
                      value={rule}
                      onChange={(event) =>
                        setDraft((current) =>
                          current.map((value, position) =>
                            position === index ? event.target.value : value,
                          ),
                        )
                      }
                      className="focus-ring mt-1 w-full rounded-lg border border-[var(--color-border)] p-2"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove rule ${index + 1}`}
                    onClick={() =>
                      setDraft((current) => current.filter((_, position) => position !== index))
                    }
                    className="focus-ring mt-6 rounded-lg border px-3 py-2 text-sm text-red-700"
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={draft.length >= 50}
                className="focus-ring rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
                onClick={() => setDraft((current) => [...current, ""])}
              >
                Add rule
              </button>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full border px-4 py-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[var(--color-navy)] px-4 py-2 text-white"
                >
                  {busy ? "Saving..." : "Save house rules"}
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
