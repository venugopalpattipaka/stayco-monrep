import { useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import {
  ADDON_TEMPLATES,
  addOnCategories,
  addOnPricingTypes,
  formatAddOnPricingLabel,
  isSingleUseAddOn,
  resolveEffectiveAddOnMaxQuantity,
  type AddOnCategory,
  type AddOnPricingType,
  type PropertyAddOn,
} from "../../functions/src/domain/addOns";

type HostAddOnsEditorProps = {
  addOns: PropertyAddOn[];
  onChange: (next: PropertyAddOn[]) => void;
};

export function HostAddOnsEditor({ addOns, onChange }: HostAddOnsEditorProps) {
  const [customTitle, setCustomTitle] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customMaxQuantity, setCustomMaxQuantity] = useState("5");
  const [customPricingType, setCustomPricingType] = useState<AddOnPricingType>("per_stay");
  const [customCategory, setCustomCategory] = useState<AddOnCategory>("experience");
  const [customDescription, setCustomDescription] = useState("");

  const activeIds = new Set(addOns.map((item) => item.id));

  function toggleTemplate(template: PropertyAddOn) {
    if (activeIds.has(template.id)) {
      onChange(addOns.filter((item) => item.id !== template.id));
      return;
    }
    onChange([...addOns, { ...template, enabled: true }]);
  }

  function addCustomAddOn() {
    const title = customTitle.trim();
    const price = Number(customPrice);
    if (!title || !Number.isFinite(price) || price < 0) return;

    const baseSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 28);
    let id = baseSlug || `addon_${Date.now()}`;
    if (activeIds.has(id)) {
      id = `${id}_${addOns.length + 1}`;
    }

    const parsedMaxQty = Math.min(20, Math.max(1, Math.round(Number(customMaxQuantity) || 5)));
    onChange([
      ...addOns,
      {
        id,
        title: title.slice(0, 80),
        ...(customDescription.trim() ? { description: customDescription.trim().slice(0, 240) } : {}),
        price: Math.round(price),
        pricingType: customPricingType,
        category: customCategory,
        maxQuantity: isSingleUseAddOn(id, title) ? 1 : parsedMaxQty,
        enabled: true,
      },
    ]);

    setCustomTitle("");
    setCustomPrice("");
    setCustomMaxQuantity("5");
    setCustomDescription("");
  }

  function updateAddOn(index: number, patch: Partial<PropertyAddOn>) {
    onChange(addOns.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function removeAddOn(index: number) {
    onChange(addOns.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-[var(--color-amber)]" />
          <h3 className="text-xs sm:text-sm font-bold text-slate-900">
            Optional Stay Add-ons (Bonfire, BBQ, Breakfast, Early Check-in...)
          </h3>
        </div>
        <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500">
          Offer optional paid extras during booking so guests can customize their stay without raising your base nightly price.
        </p>
      </div>

      {/* 1-Tap Quick Templates */}
      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Quick add templates
        </p>
        <div className="flex flex-wrap gap-2">
          {ADDON_TEMPLATES.map((template) => {
            const added = activeIds.has(template.id);
            return (
              <button
                key={template.id}
                type="button"
                aria-pressed={added}
                onClick={() => toggleTemplate(template)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  added
                    ? "border-[#1b2e4b] bg-[#1b2e4b] text-white shadow-2xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                }`}
              >
                <span>{added ? "✓ " : "+ "}</span>
                <span>{template.title}</span>
                <span className="ml-1 opacity-75">
                  (₹{template.price.toLocaleString("en-IN")})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Configured Add-ons Editable List */}
      {addOns.length > 0 ? (
        <div className="space-y-2.5">
          {addOns.map((item, idx) => {
            const singleUse = isSingleUseAddOn(item.id, item.title);
            const effectiveMaxQty = resolveEffectiveAddOnMaxQuantity(item);
            return (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
            >
              <div className="grid gap-2.5 sm:grid-cols-[1.4fr_105px_150px_115px_auto] sm:items-center">
                <input
                  type="text"
                  aria-label={`Add-on title ${idx + 1}`}
                  value={item.title}
                  onChange={(e) => updateAddOn(idx, { title: e.target.value })}
                  placeholder="Add-on name"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-[#1b2e4b]"
                />
                <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <span className="px-2 text-xs font-bold text-slate-500">₹</span>
                  <input
                    type="number"
                    min="0"
                    aria-label={`Add-on price ${idx + 1}`}
                    value={item.price}
                    onChange={(e) => updateAddOn(idx, { price: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full py-1.5 pr-2 text-xs font-bold text-slate-900 outline-none"
                  />
                </div>
                <select
                  aria-label={`Add-on pricing rule ${idx + 1}`}
                  value={item.pricingType}
                  onChange={(e) =>
                    updateAddOn(idx, { pricingType: e.target.value as AddOnPricingType })
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#1b2e4b]"
                >
                  {addOnPricingTypes.map((type) => (
                    <option key={type} value={type}>
                      {formatAddOnPricingLabel(type)}
                    </option>
                  ))}
                </select>
                {singleUse ? (
                  <span className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600">
                    Max: 1 (fixed)
                  </span>
                ) : (
                  <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <span className="px-2 text-[11px] font-semibold text-slate-500">Max</span>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      aria-label={`Add-on max quantity ${idx + 1}`}
                      value={effectiveMaxQty}
                      onChange={(e) => {
                        const parsed = Math.min(20, Math.max(1, Math.round(Number(e.target.value) || 1)));
                        updateAddOn(idx, { maxQuantity: parsed });
                      }}
                      className="w-full py-1.5 pr-2 text-xs font-bold text-slate-900 outline-none"
                    />
                  </div>
                )}
                <div className="flex items-center justify-end gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.enabled !== false}
                      onChange={(e) => updateAddOn(idx, { enabled: e.target.checked })}
                      className="rounded border-slate-300 text-[#1b2e4b]"
                    />
                    <span>Active</span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => removeAddOn(idx)}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                aria-label={`Add-on description ${idx + 1}`}
                value={item.description ?? ""}
                onChange={(e) => updateAddOn(idx, { description: e.target.value })}
                placeholder="Short note for guests (e.g. Served at 8:30 AM)"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 outline-none focus:border-[#1b2e4b]"
              />
            </div>
            );
          })}
        </div>
      ) : null}

      {/* Custom Add-on Inline Form */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Add custom extra
        </p>
        <div className="grid gap-2 sm:grid-cols-5">
          <input
            type="text"
            aria-label="Custom add-on name"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="e.g. Private Chef Dinner"
            maxLength={80}
            className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:bg-white"
          />
          <input
            type="number"
            min="0"
            aria-label="Custom add-on price"
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
            placeholder="Price (INR)"
            className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:bg-white"
          />
          <input
            type="number"
            min="1"
            max="20"
            aria-label="Custom add-on max quantity"
            value={customMaxQuantity}
            onChange={(e) => setCustomMaxQuantity(e.target.value)}
            placeholder="Max qty"
            className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:bg-white"
          />
          <select
            aria-label="Custom add-on billing type"
            value={customPricingType}
            onChange={(e) => setCustomPricingType(e.target.value as AddOnPricingType)}
            className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
          >
            {addOnPricingTypes.map((type) => (
              <option key={type} value={type}>
                {formatAddOnPricingLabel(type)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            aria-label="Custom add-on description"
            value={customDescription}
            onChange={(e) => setCustomDescription(e.target.value)}
            placeholder="Optional description shown to guests"
            maxLength={240}
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:bg-white"
          />
          <select
            aria-label="Custom add-on category"
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value as AddOnCategory)}
            className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800 outline-none"
          >
            {addOnCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addCustomAddOn}
            disabled={!customTitle.trim() || customPrice === ""}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add extra</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default HostAddOnsEditor;
