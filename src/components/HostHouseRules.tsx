import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { Modal } from "./Modal";
import { Plus, Trash2, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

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
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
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
        <span role="status" className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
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
            <fieldset disabled={busy} className="space-y-4">
              {!draft.length && (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No house rules added yet. Click &quot;Add rule&quot; below to add clear policies for your guests.
                </p>
              )}
              {draft.map((rule, index) => (
                <div key={index} className="flex items-start gap-2">
                  <label className="flex-1 text-xs font-semibold text-slate-700">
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
                      placeholder="e.g. Quiet hours from 10:00 PM to 7:00 AM."
                      className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-900 placeholder-slate-400 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove rule ${index + 1}`}
                    onClick={() =>
                      setDraft((current) => current.filter((_, position) => position !== index))
                    }
                    className="mt-6 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  disabled={draft.length >= 50}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  onClick={() => setDraft((current) => [...current, ""])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add rule</span>
                </button>
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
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
                  <span>{busy ? "Saving..." : "Save house rules"}</span>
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
