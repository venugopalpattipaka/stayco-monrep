import { useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { firestore, firebaseStorage } from "@/lib/firebase";
import { useAuth } from "@/features/auth/AuthProvider";
import { useStayTypes, type StayType } from "@/services/stayTypes";
import {
  AlertCircle,
  CheckCircle2,
  Home,
  Image as ImageIcon,
  Plus,
  Save,
  Tag,
  Upload,
  X,
} from "lucide-react";

export default function AdminStayTypesPage() {
  const { roles } = useAuth();
  const { items, error, loading } = useStayTypes();
  const [adding, setAdding] = useState<StayType | null>(null);

  if (!roles.includes("super_admin")) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        Only Super Admin can manage stay types.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
              Platform Taxonomy
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-500">Homepage Categories</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Stay Types
          </h1>
          <p className="mt-1 text-xs text-slate-500 max-w-2xl">
            Manage homepage images and labels. Lower display-order numbers appear first. Disable a
            type to hide it from browsing.
          </p>
        </div>

        <button
          type="button"
          disabled={Boolean(adding)}
          title={Boolean(adding) ? "Finish editing the current stay type first" : undefined}
          onClick={() =>
            setAdding({
              id: crypto.randomUUID(),
              name: "",
              type: "",
              image: "",
              enabled: true,
              order: items.length ? Math.max(...items.map((item) => item.order)) + 1 : 0,
            })
          }
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50 active:scale-98"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add stay type</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading stay types...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {adding && (
            <StayTypeEditor
              key={adding.id}
              item={adding}
              isNew
              onSaved={() => setAdding(null)}
              onCancel={() => setAdding(null)}
            />
          )}
          {items.map((item) => (
            <StayTypeEditor key={`${item.id}:${JSON.stringify(item)}`} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

function StayTypeEditor({
  item,
  isNew = false,
  onSaved,
  onCancel,
}: {
  item: StayType;
  isNew?: boolean;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState(item);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  return (
    <form
      className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-shadow hover:shadow-md"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        setError("");
        try {
          if (!firestore) throw new Error("Stay type service is unavailable.");
          let image = draft.image.trim();
          if (file) {
            if (!firebaseStorage) throw new Error("Image uploads are unavailable.");
            if (
              !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
              file.size > 5 * 1024 * 1024
            ) {
              throw new Error("Use a JPG, PNG or WebP image under 5 MB.");
            }
            const target = ref(
              firebaseStorage,
              `stay-type-images/${item.id}/${crypto.randomUUID()}`,
            );
            await uploadBytes(target, file, { contentType: file.type });
            image = await getDownloadURL(target);
          }
          if (!image.startsWith("https://")) {
            throw new Error("Upload an image or enter an HTTPS image URL.");
          }
          const { id, ...value } = {
            ...draft,
            name: draft.name.trim(),
            type: draft.type.trim(),
            image,
          };
          if (!value.name || !value.type || !Number.isInteger(value.order) || value.order < 0) {
            throw new Error("Enter a name, property type and a non-negative display order.");
          }
          await setDoc(doc(firestore, "stayTypes", id), value);
          setDraft({ id, ...value });
          setFile(null);
          setMessage("Saved successfully");
          onSaved?.();
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Could not save stay type.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        {draft.image ? (
          <div className="relative mb-3.5 aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <img src={draft.image} alt={draft.name} className="h-full w-full object-cover" />
            <span
              className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                draft.enabled ? "bg-emerald-600 text-white" : "bg-slate-700 text-white"
              }`}
            >
              {draft.enabled ? "Active" : "Hidden"}
            </span>
          </div>
        ) : (
          <div className="mb-3.5 flex aspect-video items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
            <ImageIcon className="h-8 w-8 text-slate-300" />
          </div>
        )}

        <fieldset disabled={busy} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">
              Display name
              <input
                required
                maxLength={80}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="e.g. Villas & Cottages"
                className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Property type
              <input
                required
                readOnly={!isNew}
                maxLength={80}
                value={draft.type}
                onChange={(event) => setDraft({ ...draft, type: event.target.value })}
                placeholder="e.g. villa"
                className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-xs read-only:bg-slate-100 read-only:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>
          </div>

          <label className="block text-xs font-bold text-slate-700">
            Upload thumbnail
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Or image URL
            <input
              type="url"
              value={draft.image}
              onChange={(event) => setDraft({ ...draft, image: event.target.value })}
              placeholder="https://..."
              className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span>Display order:</span>
              <input
                type="number"
                min={0}
                max={9999}
                required
                value={draft.order}
                onChange={(event) => setDraft({ ...draft, order: Number(event.target.value) })}
                className="w-16 rounded-lg border border-slate-200 p-1 text-xs text-center"
              />
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
                className="h-4 w-4 rounded text-[#1b2e4b]"
              />
              <span>Enabled on storefront</span>
            </label>
          </div>
        </fieldset>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={busy}
            className="min-h-[38px] rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50 active:scale-98"
          >
            {busy ? "Saving..." : "Save stay type"}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[38px] rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-98"
            >
              Cancel
            </button>
          )}
        </div>

        {message && <p role="status" className="text-xs font-semibold text-emerald-700">{message}</p>}
        {error && <p role="alert" className="text-xs font-semibold text-red-600">{error}</p>}
      </div>
    </form>
  );
}
