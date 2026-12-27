import { formatINR } from "@/utils/format";
import { Check, Clock, Flame, Minus, Plus, Sparkles, UtensilsCrossed } from "lucide-react";
import {
  calculateAddOnUnitTotal,
  canonicalAddOnTitle,
  formatAddOnPricingLabel,
  resolveEffectiveAddOnMaxQuantity,
  type AddOnCategory,
  type PropertyAddOn,
  type SelectedAddOnInput,
} from "../../functions/src/domain/addOns";

type GuestAddOnsSelectorProps = {
  addOns?: PropertyAddOn[];
  selected: SelectedAddOnInput[];
  nights: number;
  guests: number;
  compact?: boolean;
  onChange: (next: SelectedAddOnInput[]) => void;
};

function CategoryIcon({ category }: { category?: AddOnCategory }) {
  switch (category) {
    case "food":
      return <UtensilsCrossed className="h-4 w-4 text-[var(--color-amber)]" />;
    case "timing":
      return <Clock className="h-4 w-4 text-[var(--color-amber)]" />;
    case "experience":
      return <Flame className="h-4 w-4 text-[var(--color-amber)]" />;
    default:
      return <Sparkles className="h-4 w-4 text-[var(--color-amber)]" />;
  }
}

export function GuestAddOnsSelector({
  addOns,
  selected,
  nights,
  guests,
  compact = false,
  onChange,
}: GuestAddOnsSelectorProps) {
  const activeAddOns = (addOns ?? []).filter((item) => item.enabled !== false);
  if (!activeAddOns.length) return null;

  const qtyById = new Map(selected.map((s) => [s.addOnId, s.quantity]));

  const updateQuantity = (addOn: PropertyAddOn, nextQty: number) => {
    const maxAllowed = resolveEffectiveAddOnMaxQuantity(addOn);
    const clamped = Math.max(0, Math.min(maxAllowed, nextQty));
    const filtered = selected.filter((item) => item.addOnId !== addOn.id);
    if (clamped > 0) {
      onChange([...filtered, { addOnId: addOn.id, quantity: clamped }]);
    } else {
      onChange(filtered);
    }
  };

  const totalExtra = activeAddOns.reduce((sum, item) => {
    const rawQty = qtyById.get(item.id) ?? 0;
    const qty = Math.min(rawQty, resolveEffectiveAddOnMaxQuantity(item));
    if (!qty) return sum;
    return sum + calculateAddOnUnitTotal(item, qty, { nights, guests });
  }, 0);

  return (
    <div
      className={
        compact
          ? "rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs"
          : "rounded-2xl border border-[var(--color-border)] bg-white p-4 sm:p-5 shadow-xs"
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-50 text-[var(--color-amber)]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--color-navy)]">
              Enhance your stay (Add-ons)
            </h3>
            <p className="truncate text-[11px] text-slate-500">
              Optional extras added to your booking total
            </p>
          </div>
        </div>
        {totalExtra > 0 ? (
          <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
            +{formatINR(totalExtra)}
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
            Optional
          </span>
        )}
      </div>

      <div className="mt-3 space-y-2.5">
        {activeAddOns.map((item) => {
          const maxQty = resolveEffectiveAddOnMaxQuantity(item);
          const qty = Math.min(qtyById.get(item.id) ?? 0, maxQty);
          const isSelected = qty > 0;
          const lineAmount = isSelected
            ? calculateAddOnUnitTotal(item, qty, { nights, guests })
            : calculateAddOnUnitTotal(item, 1, { nights, guests });

          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 sm:p-3 transition ${
                isSelected
                  ? "border-[#1b2e4b]/40 bg-blue-50/35"
                  : "border-slate-200/80 bg-slate-50/50"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white border border-slate-200/70">
                  <CategoryIcon category={item.category} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900">
                    {canonicalAddOnTitle(item.title, item.id)}
                  </p>
                  {item.description ? (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                      {item.description}
                    </p>
                  ) : null}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    <span className="font-extrabold text-[var(--color-navy)]">
                      {formatINR(item.price)}
                    </span>
                    <span className="text-slate-500">
                      {formatAddOnPricingLabel(item.pricingType)}
                    </span>
                    {maxQty > 1 ? (
                      <span className="text-slate-400">· Max {maxQty}</span>
                    ) : null}
                    {isSelected && lineAmount !== item.price ? (
                      <span className="font-bold text-emerald-700">
                        · Total {formatINR(lineAmount)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {qty === 0 ? (
                  <button
                    type="button"
                    aria-label={`Add ${item.title}`}
                    onClick={() => updateQuantity(item, 1)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#1b2e4b] bg-white px-3 text-xs font-bold text-[#1b2e4b] transition hover:bg-slate-50 active:scale-95"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                ) : maxQty === 1 ? (
                  <button
                    type="button"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => updateQuantity(item, 0)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#1b2e4b] px-3 text-xs font-bold text-white transition active:scale-95"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Added</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#1b2e4b]/25 bg-white p-1 shadow-2xs">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.title}`}
                      onClick={() => updateQuantity(item, qty - 1)}
                      className="grid h-6 w-6 place-items-center rounded-lg bg-slate-100 text-slate-800"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[18px] text-center text-xs font-extrabold text-[#1b2e4b]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.title}`}
                      disabled={qty >= maxQty}
                      onClick={() => updateQuantity(item, qty + 1)}
                      className="grid h-6 w-6 place-items-center rounded-lg bg-[#1b2e4b] text-white disabled:opacity-35"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default GuestAddOnsSelector;
