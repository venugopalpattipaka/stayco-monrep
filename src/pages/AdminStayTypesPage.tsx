import { useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { firestore, firebaseStorage } from "@/lib/firebase";
import { useAuth } from "@/features/auth/AuthProvider";
import { useStayTypes, type StayType } from "@/services/stayTypes";

export default function AdminStayTypesPage() {
  const { roles } = useAuth();
  const { items, error, loading } = useStayTypes();
  const [adding, setAdding] = useState<StayType | null>(null);
  if (!roles.includes("super_admin"))
    return <p className="p-5">Only Super Admin can manage stay types.</p>;
  return (
    <section className="mx-auto max-w-6xl p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Stay types</h1>
          <p className="mt-2 text-sm">
            Manage homepage images and labels. Lower display-order numbers appear first. Disable a
            type to hide it from browsing.
          </p>
        </div>
        <button
          disabled={Boolean(adding)}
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
          className="rounded-full bg-[var(--color-navy)] px-4 py-2 text-white disabled:opacity-50"
        >
          Add stay type
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-4 text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <p>Loading stay types...</p>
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
    </section>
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
  return (
    <form
      className="rounded-xl border border-[var(--color-border)] bg-white p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          if (!firestore) throw new Error("Stay type service is unavailable.");
          let image = draft.image.trim();
          if (file) {
            if (!firebaseStorage) throw new Error("Image uploads are unavailable.");
            if (
              !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
              file.size > 5 * 1024 * 1024
            )
              throw new Error("Use a JPG, PNG or WebP image under 5 MB.");
            const target = ref(
              firebaseStorage,
              `stay-type-images/${item.id}/${crypto.randomUUID()}`,
            );
            await uploadBytes(target, file, { contentType: file.type });
            image = await getDownloadURL(target);
          }
          if (!image.startsWith("https://"))
            throw new Error("Upload an image or enter an HTTPS image URL.");
          const { id, ...value } = {
            ...draft,
            name: draft.name.trim(),
            type: draft.type.trim(),
            image,
          };
          if (!value.name || !value.type || !Number.isInteger(value.order) || value.order < 0)
            throw new Error("Enter a name, property type and a non-negative display order.");
          await setDoc(doc(firestore, "stayTypes", id), value);
          setDraft({ id, ...value });
          setFile(null);
          setMessage("Saved");
          onSaved?.();
        } catch (reason) {
          setMessage(reason instanceof Error ? reason.message : "Could not save stay type.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {draft.image && (
        <img
          src={draft.image}
          alt={draft.name}
          className="mb-3 h-40 w-full rounded-lg object-cover"
        />
      )}
      <fieldset disabled={busy} className="grid gap-3 text-sm">
        <label>
          Display name
          <input
            required
            maxLength={80}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <label>
          Property type
          <input
            required
            readOnly={!isNew}
            maxLength={80}
            value={draft.type}
            onChange={(event) => setDraft({ ...draft, type: event.target.value })}
            className="mt-1 w-full rounded border p-2 read-only:bg-slate-50"
          />
          <span className="mt-1 block text-xs text-slate-500">
            {isNew
              ? "For example: Resort or Cabin. Hosts can select this type."
              : "Kept stable so existing listings and search links continue to match."}
          </span>
        </label>
        <label>
          Upload image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="mt-1 block w-full"
          />
        </label>
        <label>
          Or image URL
          <input
            type="url"
            value={draft.image}
            onChange={(event) => setDraft({ ...draft, image: event.target.value })}
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <label>
          Display order
          <input
            type="number"
            min={0}
            max={9999}
            required
            value={draft.order}
            onChange={(event) => setDraft({ ...draft, order: Number(event.target.value) })}
            className="ml-3 w-24 rounded border p-2"
          />
        </label>
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
          />
          Enabled
        </label>
        <div className="flex gap-3">
          <button className="rounded-full bg-[var(--color-navy)] px-4 py-2 text-white">
            {busy ? "Saving..." : "Save stay type"}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </fieldset>
      {message && (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
