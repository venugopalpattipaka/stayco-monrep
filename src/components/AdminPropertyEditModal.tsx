import { HostAddOnsEditor } from "@/components/HostAddOnsEditor";
import { Modal } from "@/components/Modal";
import { adminOperation } from "@/services/operationsService";
import { normalizePropertyAddOns, type PropertyAddOn } from "../../functions/src/domain/addOns";
import {
  MIN_PROPERTY_DESCRIPTION_LENGTH,
  countTrimmedDescriptionChars,
  validatePropertyDescription,
} from "../../functions/src/domain/propertyValidation";
import { validateIndiaCoordinates } from "../../functions/src/domain/indiaLocation";
import { useState } from "react";
import { AlertCircle, Check } from "lucide-react";

type EditTab = "basic" | "addons" | "rooms" | "location";

const CATEGORIES = [
  "Farmstay",
  "Resort",
  "Pool villa",
  "Camping",
  "Glamping",
  "Heritage stay",
  "Weekend home",
  "Service apartment",
  "Cottage",
  "Houseboat",
  "Cabin",
  "Other",
] as const;

const COMMON_AMENITIES = [
  "Wi-Fi",
  "Kitchen",
  "Air conditioning",
  "Pool",
  "Free parking",
  "TV",
  "Dedicated workspace",
  "Washing machine",
  "Bonfire",
  "Barbecue",
  "Garden",
  "Power backup",
] as const;

const INPUT_CLASS =
  "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20";

export function AdminPropertyEditModal({
  property,
  onClose,
  onSaved,
}: {
  property: { id: string; data: Record<string, unknown> };
  onClose: () => void;
  onSaved: (updatedData?: Record<string, unknown>) => void;
}) {
  const data = property.data;
  const [activeTab, setActiveTab] = useState<EditTab>("basic");

  const [title, setTitle] = useState(String(data.name ?? data.title ?? ""));
  const [category, setCategory] = useState(String(data.category ?? ""));
  const [tagline, setTagline] = useState(String(data.tagline ?? ""));
  const [description, setDescription] = useState(String(data.description ?? ""));

  const [basePrice, setBasePrice] = useState(String(data.basePrice ?? ""));
  const [cleaningFee, setCleaningFee] = useState(String(data.cleaningFee ?? 0));
  const [taxPercent, setTaxPercent] = useState(String(data.taxPercent ?? 12));
  const [serviceFeePercent, setServiceFeePercent] = useState(String(data.serviceFeePercent ?? 0));
  const [weekendPremium, setWeekendPremium] = useState(String(data.weekendPremium ?? 0));
  const [bookingMode, setBookingMode] = useState<"request" | "instant">(
    data.bookingMode === "instant" ? "instant" : "request",
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    String(data.cancellationPolicy ?? ""),
  );
  const [freeCancellation, setFreeCancellation] = useState(Boolean(data.freeCancellation));

  const [addOns, setAddOns] = useState<PropertyAddOn[]>(() =>
    normalizePropertyAddOns(data.addOns),
  );
  const [amenities, setAmenities] = useState<string[]>(() =>
    Array.isArray(data.amenities) ? data.amenities.map(String).filter(Boolean) : [],
  );
  const [customAmenity, setCustomAmenity] = useState("");

  const [guests, setGuests] = useState(String(data.guests ?? 2));
  const [bedrooms, setBedrooms] = useState(String(data.bedrooms ?? 1));
  const [beds, setBeds] = useState(String(data.beds ?? 1));
  const [bathrooms, setBathrooms] = useState(String(data.bathrooms ?? 1));
  const [minimumStay, setMinimumStay] = useState(String(data.minimumStay ?? 1));
  const [checkIn, setCheckIn] = useState(String(data.checkIn ?? "12:00"));
  const [checkOut, setCheckOut] = useState(String(data.checkOut ?? "10:00"));

  const [city, setCity] = useState(String(data.city ?? ""));
  const [state, setState] = useState(String(data.state ?? ""));
  const [address, setAddress] = useState(String(data.address ?? ""));
  const [postcode, setPostcode] = useState(String(data.postcode ?? ""));
  const [landmark, setLandmark] = useState(String(data.landmark ?? ""));
  const [googleMapsLink, setGoogleMapsLink] = useState(String(data.googleMapsLink ?? ""));
  const [houseRules, setHouseRules] = useState<string>(() =>
    Array.isArray(data.houseRules) ? data.houseRules.map(String).join("\n") : "",
  );

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const customAmenitiesList = amenities.filter(
    (item) => !COMMON_AMENITIES.includes(item as (typeof COMMON_AMENITIES)[number]),
  );

  const toggleAmenity = (amenity: string) => {
    setAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((item) => item !== amenity) : [...prev, amenity],
    );
  };

  const addCustomAmenityItem = () => {
    const clean = customAmenity.trim().replace(/\s+/g, " ");
    if (!clean) return;
    if (!amenities.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      setAmenities((prev) => [...prev, clean]);
    }
    setCustomAmenity("");
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanCity = city.trim();
    const cleanState = state.trim();
    const numericPrice = Number(basePrice);
    if (!cleanTitle) {
      setActiveTab("basic");
      setError("Property name is required.");
      return;
    }
    const descriptionError = validatePropertyDescription(description);
    if (descriptionError) {
      setActiveTab("basic");
      setError(descriptionError);
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setActiveTab("basic");
      setError("Enter a valid positive base price per night.");
      return;
    }
    if (latitude.trim() || longitude.trim()) {
      const coordCheck = validateIndiaCoordinates(latitude, longitude);
      if (!coordCheck.valid) {
        setActiveTab("location");
        setError(coordCheck.message);
        return;
      }
    }

    setSaving(true);
    setError("");

    const normalizedAddOns = normalizePropertyAddOns(addOns);
    const rulesArray = houseRules
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const propertyData: Record<string, unknown> = {
      name: cleanTitle,
      category: category.trim(),
      tagline: tagline.trim(),
      description: description.trim(),
      basePrice: numericPrice,
      cleaningFee: Math.max(0, Number(cleaningFee) || 0),
      taxPercent: Math.min(100, Math.max(0, Number(taxPercent) || 0)),
      serviceFeePercent: Math.min(100, Math.max(0, Number(serviceFeePercent) || 0)),
      weekendPremium: Math.min(200, Math.max(0, Number(weekendPremium) || 0)),
      bookingMode,
      cancellationPolicy: cancellationPolicy.trim(),
      freeCancellation,
      addOns: normalizedAddOns,
      amenities,
      guests: Math.max(1, Number(guests) || 1),
      bedrooms: Math.max(0, Number(bedrooms) || 0),
      beds: Math.max(0, Number(beds) || 0),
      bathrooms: Math.max(0, Number(bathrooms) || 0),
      minimumStay: Math.max(1, Number(minimumStay) || 1),
      checkIn: checkIn.trim() || "12:00",
      checkOut: checkOut.trim() || "10:00",
      city: cleanCity,
      state: cleanState,
      address: address.trim(),
      postcode: postcode.trim(),
      landmark: landmark.trim(),
      googleMapsLink: googleMapsLink.trim(),
      houseRules: rulesArray,
    };

    void adminOperation({
      action: "property_update",
      targetId: property.id,
      title: cleanTitle,
      city: cleanCity,
      state: cleanState,
      basePrice: numericPrice,
      propertyData,
    })
      .then(() => {
        onSaved({
          ...propertyData,
          title: cleanTitle,
          location: [cleanCity, cleanState].filter(Boolean).join(", "),
        });
        onClose();
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not update property."),
      )
      .finally(() => setSaving(false));
  };

  const tabs: Array<{ id: EditTab; label: string; count?: number }> = [
    { id: "basic", label: "Basic & Pricing" },
    { id: "addons", label: "Add-ons & Amenities", count: addOns.length },
    { id: "rooms", label: "Rooms & Timing" },
    { id: "location", label: "Location & Rules" },
  ];

  return (
    <Modal
      size="xl"
      disableBodyScroll
      title={title || "Edit Property"}
      description="Update listing details, pricing, and Stay Add-ons directly."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col">
        {/* Clean Pinned Pill Tab Switcher */}
        <div
          role="tablist"
          aria-label="Property edit sections"
          className="grid shrink-0 grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-slate-100 p-1 mb-3"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-white text-[#1b2e4b] shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {typeof tab.count === "number" && tab.count > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Single Scrollable Area Right Below Tabs */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1.5 py-1 space-y-4">
          {activeTab === "basic" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Property name
                  <input
                    required
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Category
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Select category</option>
                    {CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Tagline
                <input
                  value={tagline}
                  onChange={(event) => setTagline(event.target.value)}
                  placeholder="Short catchy highlight for search cards"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                <span className="flex items-center justify-between gap-2">
                  <span>Description *</span>
                  <span
                    className={`text-[11px] font-medium ${
                      countTrimmedDescriptionChars(description) >= MIN_PROPERTY_DESCRIPTION_LENGTH
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }`}
                  >
                    {countTrimmedDescriptionChars(description)} / {MIN_PROPERTY_DESCRIPTION_LENGTH} min characters
                  </span>
                </span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className={INPUT_CLASS}
                />
                {validatePropertyDescription(description) ? (
                  <span role="alert" className="mt-1 block text-[11px] font-medium text-rose-700">
                    {validatePropertyDescription(description)}
                  </span>
                ) : null}
              </label>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Base price / night
                  <input
                    required
                    min="1"
                    type="number"
                    value={basePrice}
                    onChange={(event) => setBasePrice(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Cleaning fee
                  <input
                    min="0"
                    type="number"
                    value={cleaningFee}
                    onChange={(event) => setCleaningFee(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  GST (%)
                  <input
                    min="0"
                    max="100"
                    type="number"
                    value={taxPercent}
                    onChange={(event) => setTaxPercent(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                {Number(serviceFeePercent) > 0 && (
                  <label className="block text-xs font-semibold text-slate-700">
                    Service fee (%)
                    <input
                      min="0"
                      max="100"
                      type="number"
                      value={serviceFeePercent}
                      onChange={(event) => setServiceFeePercent(event.target.value)}
                      className={INPUT_CLASS}
                    />
                  </label>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Booking mode
                  <select
                    value={bookingMode}
                    onChange={(event) =>
                      setBookingMode(event.target.value === "instant" ? "instant" : "request")
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="request">Request to book</option>
                    <option value="instant">Instant booking</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Weekend premium (%)
                  <input
                    min="0"
                    max="200"
                    type="number"
                    value={weekendPremium}
                    onChange={(event) => setWeekendPremium(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Cancellation policy
                  <input
                    value={cancellationPolicy}
                    onChange={(event) => setCancellationPolicy(event.target.value)}
                    placeholder="e.g. Flexible, Moderate, Strict"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs">
                <span>
                  <span className="block font-semibold text-slate-900">Free cancellation</span>
                  <span className="text-slate-500">Show flexible cancellation terms to guests</span>
                </span>
                <input
                  type="checkbox"
                  checked={freeCancellation}
                  onChange={(event) => setFreeCancellation(event.target.checked)}
                  className="h-4 w-4 accent-[#1b2e4b]"
                />
              </label>
            </div>
          )}

          {activeTab === "addons" && (
            <div className="space-y-5">
              <HostAddOnsEditor addOns={addOns} onChange={setAddOns} />

              <div className="border-t border-slate-200 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Amenities ({amenities.length})
                </h4>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {COMMON_AMENITIES.map((amenity) => {
                    const checked = amenities.includes(amenity);
                    return (
                      <button
                        key={amenity}
                        type="button"
                        onClick={() => toggleAmenity(amenity)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                          checked
                            ? "border-[#1b2e4b] bg-[#1b2e4b] text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                        <span>{amenity}</span>
                      </button>
                    );
                  })}
                  {customAmenitiesList.map((amenity) => (
                    <button
                      key={amenity}
                      type="button"
                      onClick={() => toggleAmenity(amenity)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#1b2e4b] bg-[#1b2e4b] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      <Check className="h-3 w-3" />
                      <span>{amenity}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    value={customAmenity}
                    onChange={(event) => setCustomAmenity(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addCustomAmenityItem();
                      }
                    }}
                    placeholder="Add custom amenity..."
                    maxLength={60}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#1b2e4b] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomAmenityItem}
                    className="rounded-xl border border-[#1b2e4b] px-4 py-2 text-xs font-semibold text-[#1b2e4b] hover:bg-slate-50"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "rooms" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Max guests
                  <input
                    min="1"
                    type="number"
                    value={guests}
                    onChange={(event) => setGuests(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Bedrooms
                  <input
                    min="0"
                    type="number"
                    value={bedrooms}
                    onChange={(event) => setBedrooms(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Beds
                  <input
                    min="0"
                    type="number"
                    value={beds}
                    onChange={(event) => setBeds(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Bathrooms
                  <input
                    min="0"
                    type="number"
                    value={bathrooms}
                    onChange={(event) => setBathrooms(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Minimum nights
                  <input
                    min="1"
                    type="number"
                    value={minimumStay}
                    onChange={(event) => setMinimumStay(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 border-t border-slate-200 pt-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Check-in time
                  <input
                    type="time"
                    value={checkIn}
                    onChange={(event) => setCheckIn(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Check-out time
                  <input
                    type="time"
                    value={checkOut}
                    onChange={(event) => setCheckOut(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "location" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-slate-700">
                  City
                  <input
                    required
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  State
                  <input
                    required
                    value={state}
                    onChange={(event) => setState(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Postcode
                  <input
                    value={postcode}
                    onChange={(event) => setPostcode(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Street address
                <input
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Landmark
                  <input
                    value={landmark}
                    onChange={(event) => setLandmark(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Google Maps link
                  <input
                    value={googleMapsLink}
                    onChange={(event) => setGoogleMapsLink(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                House rules (one rule per line)
                <textarea
                  rows={4}
                  value={houseRules}
                  onChange={(event) => setHouseRules(event.target.value)}
                  placeholder="No smoking indoors&#10;Quiet hours after 10 PM"
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Clean Pinned Single-Action Footer */}
        <div className="mt-3 shrink-0 flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] text-slate-500">
            Changes update immediately while preserving listing status.
          </span>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              disabled={saving || Boolean(validatePropertyDescription(description))}
              type="submit"
              className="min-h-[38px] rounded-xl bg-[#1b2e4b] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Updating..." : "Update property"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default AdminPropertyEditModal;
