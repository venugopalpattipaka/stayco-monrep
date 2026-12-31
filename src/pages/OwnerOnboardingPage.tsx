import { FormField } from "@/components/FormField";
import { HostAddOnsEditor } from "@/components/HostAddOnsEditor";
import HostLocationFields from "@/components/HostLocationFields";
import type { PropertyAddOn } from "../../functions/src/domain/addOns";
import {
  MIN_PROPERTY_DESCRIPTION_LENGTH,
  countTrimmedDescriptionChars,
  validatePropertyDescription,
} from "../../functions/src/domain/propertyValidation";
import { validateIndiaCoordinates } from "../../functions/src/domain/indiaLocation";
import { useAuth } from "@/features/auth/AuthProvider";
import { uploadOwnerApplicationImage, validatePropertyImage } from "@/services/imageUploadService";
import {
  applyForOwner,
  listOwnerApplications,
  removeOwnerApplication,
  updateOwnerApplication,
  saveOwnerApplicationDraft,
} from "@/services/ownerService";
import {
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPricing,
} from "@/services/subscriptionPlans";
import type { SubscriptionPlanId, BillingCycle } from "@/types/subscription";
import type { OwnerPropertyImage } from "@/types/firestore";
import { navigateToApplication } from "@/services/sessionService";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  AlertCircle,
  Building2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import { isNativePlatform, pickNativePhotos } from "@/platform";

const HostLocationPicker = lazy(() => import("@/components/HostLocationPicker"));

const propertyTypes = [
  ["Farmstay", "Farmstay", "\u{1F33E}"],
  ["Resort", "Resort", "\u{1F3E8}"],
  ["Pool villa", "Pool Villa", "\u{1F3CA}"],
  ["Camping", "Camping", "\u26FA"],
  ["Glamping", "Glamping", "\u2728"],
  ["Heritage stay", "Heritage", "\u{1F3DB}"],
  ["Weekend home", "Weekend Home", "\u{1F3E1}"],
  ["Service apartment", "Service Apt", "\u{1F3E2}"],
] as const;

const amenities = [
  "Pool",
  "WiFi",
  "Parking",
  "Kitchen",
  "AC",
  "Bonfire",
  "Trekking",
  "Cycling",
  "Restaurant",
  "Bar",
  "Spa",
  "Garden",
];

type PropertyApplication = {
  category: string;
  name: string;
  tagline: string;
  city: string;
  state: string;
  address: string;
  postcode: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  bedrooms: number;
  bathrooms: number;
  guests: number;
  amenities: string[];
  addOns: PropertyAddOn[];
  houseRules: string[];
  cancellationPolicy: "" | "flexible" | "moderate" | "strict";
  basePrice: string;
  weekendPremium: number;
  minimumStay: number;
  instantBook: boolean;
  freeCancellation: boolean;
  selectedPhotoCount: number;
  images: OwnerPropertyImage[];
  hasMultipleUnits: boolean;
  units: Array<{
    name: string;
    quantity: number | "";
    maxGuests: number | "";
    pricePerNight: string;
    bedrooms?: number | "";
    bathrooms?: number | "";
  }>;
};

const initialProperty: PropertyApplication = {
  category: "Farmstay",
  name: "",
  tagline: "",
  city: "",
  state: "",
  address: "",
  postcode: "",
  landmark: "",
  latitude: null,
  longitude: null,
  description: "",
  bedrooms: 2,
  bathrooms: 1,
  guests: 4,
  amenities: [],
  addOns: [],
  houseRules: [],
  cancellationPolicy: "",
  basePrice: "",
  weekendPremium: 20,
  minimumStay: 1,
  instantBook: false,
  freeCancellation: false,
  selectedPhotoCount: 0,
  images: [],
  hasMultipleUnits: false,
  units: [],
};

function CounterRow({
  label,
  value,
  minimum = 0,
  onChange,
}: {
  label: string;
  value: number;
  minimum?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-slate-200 py-2.5 last:border-0">
      <span className="text-xs sm:text-sm font-medium text-slate-800">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={value <= minimum}
          title={value <= minimum ? `Minimum ${minimum} reached` : undefined}
          onClick={() => onChange(value - 1)}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full border border-slate-300 text-base font-semibold text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 active:scale-95 transition"
        >
          -
        </button>
        <span className="w-5 text-center text-xs sm:text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => onChange(value + 1)}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full border border-slate-300 text-base font-semibold text-slate-800 active:scale-95 transition"
        >
          +
        </button>
      </div>
    </div>
  );
}

function Toggle({
  checked,
  label,
  detail,
  onChange,
}: {
  checked: boolean;
  label: string;
  detail: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-200 py-2.5 last:border-0">
      <div>
        <p className="text-xs sm:text-sm font-medium text-slate-800">{label}</p>
        <p className="text-[11px] text-slate-500">{detail}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] relative h-6 w-11 rounded-full transition ${checked ? "bg-[#1b2e4b]" : "bg-slate-300"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-5.5" : "left-0.5"}`}
        />
      </button>
    </div>
  );
}

export function OwnerOnboardingPage() {
  const { user, roles, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [property, setProperty] = useState<PropertyApplication>(initialProperty);
  const [status, setStatus] = useState("");
  const [customAmenity, setCustomAmenity] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [applications, setApplications] = useState<
    Array<{ id: string; status: string; propertyProfile?: Record<string, unknown> }>
  >([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const coverFileInput = useRef<HTMLInputElement>(null);
  const skipHydrateApplicationIdRef = useRef<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const editingId = searchParams.get("application");

  // Plan Selection State (extracted from URL query, preserved across steps)
  const planParam = searchParams.get("plan") as SubscriptionPlanId;
  const cycleParam = searchParams.get("cycle") as BillingCycle;

  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>(
    planParam && ["starter", "growth", "premium"].includes(planParam) ? planParam : "growth"
  );
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<BillingCycle>(
    cycleParam && ["monthly", "annual"].includes(cycleParam) ? cycleParam : "monthly"
  );
  const [showPlanSwitcher, setShowPlanSwitcher] = useState(false);

  // Synchronize plan from query params when they change
  useEffect(() => {
    if (planParam && ["starter", "growth", "premium"].includes(planParam)) {
      setSelectedPlanId(planParam);
    }
    if (cycleParam && ["monthly", "annual"].includes(cycleParam)) {
      setSelectedBillingCycle(cycleParam);
    }
  }, [planParam, cycleParam]);

  const currentPlan = SUBSCRIPTION_PLANS[selectedPlanId] || SUBSCRIPTION_PLANS.growth;
  const currentPricing = calculateSubscriptionPricing(selectedPlanId, selectedBillingCycle);

  // Load existing applications
  useEffect(() => {
    if (!user) return;
    void listOwnerApplications(user.uid)
      .then((items) => {
        setApplications(items);
        if (editingId && skipHydrateApplicationIdRef.current === editingId) {
          skipHydrateApplicationIdRef.current = null;
          return;
        }
        const editingApplication = items.find((item) => item.id === editingId);
        if (editingApplication && ["draft", "pending"].includes(editingApplication.status)) {
          const profile = editingApplication.propertyProfile as Partial<PropertyApplication> & {
            selectedPlanId?: SubscriptionPlanId;
            billingCycle?: BillingCycle;
          };
          setProperty({
            ...initialProperty,
            ...profile,
          });
          if (profile.selectedPlanId && ["starter", "growth", "premium"].includes(profile.selectedPlanId)) {
            setSelectedPlanId(profile.selectedPlanId);
          }
          if (profile.billingCycle && ["monthly", "annual"].includes(profile.billingCycle)) {
            setSelectedBillingCycle(profile.billingCycle);
          }
        }
      })
      .catch(() => undefined);
  }, [editingId, user]);

  const update = (changes: Partial<PropertyApplication>) =>
    setProperty((current) => ({ ...current, ...changes }));

  const updateUnit = (index: number, changes: Partial<PropertyApplication["units"][number]>) =>
    update({
      units: property.units.map((unit, unitIndex) =>
        unitIndex === index ? { ...unit, ...changes } : unit,
      ),
    });

  const addUnit = () => {
    const currentTotalUnits = property.units.reduce((sum, u) => sum + (Number(u.quantity) || 1), 0);
    if (currentTotalUnits >= currentPlan.maximumUnits) {
      toast.error(`Your ${currentPlan.name} plan includes up to ${currentPlan.maximumUnits} units. Please upgrade or adjust quantity.`);
    }
    update({
      units: [
        ...property.units,
        {
          name: "",
          quantity: 1,
          bedrooms: 1,
          bathrooms: 1,
          maxGuests: Math.max(1, property.guests),
          pricePerNight: property.basePrice || "3500",
        },
      ],
    });
  };

  const totalUnitsUsed = useMemo(() => {
    if (!property.hasMultipleUnits) return 1;
    return property.units.reduce((total, unit) => total + Number(unit.quantity || 1), 0);
  }, [property.hasMultipleUnits, property.units]);

  const applicationProfile = useMemo(() => {
    const base = property.hasMultipleUnits
      ? {
          ...property,
          units: property.units.map((unit) => ({
            ...unit,
            bedrooms: unit.bedrooms ?? 1,
            bathrooms: unit.bathrooms ?? 1,
          })),
          bedrooms: property.units.reduce(
            (total, unit) => total + Number(unit.bedrooms || 0) * Number(unit.quantity || 0),
            0,
          ),
          bathrooms: property.units.reduce(
            (total, unit) => total + Number(unit.bathrooms || 0) * Number(unit.quantity || 0),
            0,
          ),
          guests: property.units.reduce(
            (total, unit) => total + Number(unit.maxGuests || 0) * Number(unit.quantity || 0),
            0,
          ),
          basePrice: property.units.length
            ? String(Math.min(...property.units.map((unit) => Number(unit.pricePerNight) || 0)))
            : "",
        }
      : { ...property, units: [] };

    return {
      ...base,
      selectedPlanId,
      billingCycle: selectedBillingCycle,
      pricingModel: "0_commission_subscription",
      eligibleForTrial: true,
      trialDays: 60,
    };
  }, [property, selectedPlanId, selectedBillingCycle]);

  const toggleAmenity = (amenity: string) => {
    update({
      amenities: property.amenities.includes(amenity)
        ? property.amenities.filter((item) => item !== amenity)
        : [...property.amenities, amenity],
    });
  };

  const addCustomAmenity = () => {
    const value = customAmenity.trim().replace(/\s+/g, " ");
    if (!value || property.amenities.some((item) => item.toLowerCase() === value.toLowerCase()))
      return;
    update({ amenities: [...property.amenities, value] });
    setCustomAmenity("");
  };

  const uploadPhotos = async (
    files: FileList | File[] | null,
    mode: "cover" | "gallery" = "gallery",
  ) => {
    if (!files || !user || isUploading) return;
    const rawFiles = Array.from(files);
    if (!rawFiles.length) return;
    const selected =
      mode === "cover"
        ? rawFiles.slice(0, 1)
        : rawFiles.slice(0, Math.max(0, 4 - property.images.length));
    if (!selected.length) {
      setError("You can upload up to four photos.");
      return;
    }
    const preservedScrollY = typeof window !== "undefined" ? window.scrollY : null;
    setIsUploading(true);
    setError("");
    try {
      const applicationId =
        editingId ?? (await saveOwnerApplicationDraft(user.uid, applicationProfile));
      if (!editingId) {
        skipHydrateApplicationIdRef.current = applicationId;
        setSearchParams(
          { application: applicationId, plan: selectedPlanId, cycle: selectedBillingCycle },
          { replace: true },
        );
      }
      const uploaded: OwnerPropertyImage[] = [];
      const failed: string[] = [];
      for (const file of selected) {
        const validation = validatePropertyImage(file);
        if (validation) {
          failed.push(`${file.name}: ${validation}`);
          continue;
        }
        try {
          setStatus(`Uploading ${file.name}...`);
          uploaded.push(
            await uploadOwnerApplicationImage(user.uid, applicationId, file, (progress) =>
              setStatus(`Uploading ${file.name}: ${progress}%`),
            ),
          );
        } catch (reason) {
          failed.push(
            `${file.name}: ${reason instanceof Error ? reason.message : "upload failed"}`,
          );
        }
      }
      if (!uploaded.length && failed.length) throw new Error(failed.join(" "));
      if (!uploaded.length) return;

      // Preserve existing gallery order strictly:
      // - "cover" places or replaces ONLY the designated cover photo at slot 0.
      // - "gallery" appends new photos after existing images without changing cover or order.
      let images: OwnerPropertyImage[];
      if (mode === "cover") {
        const coverPhoto: OwnerPropertyImage = { ...uploaded[0], isCover: true };
        const existingGallery = property.images.length
          ? property.images.slice(1).map((img) => ({ ...img, isCover: false }))
          : [];
        images = [coverPhoto, ...existingGallery];
      } else {
        const existingHasCover = property.images.some((img) => img.isCover);
        images = [
          ...property.images,
          ...uploaded.map((img, idx) => ({
            ...img,
            isCover: !existingHasCover && property.images.length === 0 && idx === 0,
          })),
        ];
        if (!images.some((img) => img.isCover) && images.length > 0) {
          images[0] = { ...images[0], isCover: true };
        }
      }

      update({ images, selectedPhotoCount: images.length });
      try {
        await saveOwnerApplicationDraft(
          user.uid,
          { ...applicationProfile, images, selectedPhotoCount: images.length },
          applicationId,
        );
        setApplications(await listOwnerApplications(user.uid));
      } catch {
        // Non-fatal: uploaded image URLs are already in form state and will persist on submit.
      }
      setStatus(
        `${images.length} photo${images.length === 1 ? "" : "s"} saved.${failed.length ? ` ${failed.join(" ")}` : ""}`,
      );
      toast.success(
        mode === "cover" ? "Cover photo saved successfully!" : "Photos saved successfully!",
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload photos.");
      toast.error(reason instanceof Error ? reason.message : "Photo upload failed.");
    } finally {
      setIsUploading(false);
      if (preservedScrollY !== null && typeof window !== "undefined") {
        requestAnimationFrame(() => {
          if (Math.abs(window.scrollY - preservedScrollY) > 40) {
            window.scrollTo({ top: preservedScrollY, behavior: "instant" as ScrollBehavior });
          }
        });
      }
    }
  };

  const removeOnboardingPhoto = (index: number) => {
    const next = property.images.filter((_, idx) => idx !== index);
    const normalized = next.map((img, idx) => ({
      ...img,
      isCover: next.some((item) => item.isCover) ? Boolean(img.isCover) : idx === 0,
    }));
    update({ images: normalized, selectedPhotoCount: normalized.length });
  };

  const reorderGalleryPhoto = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex < 1 ||
      toIndex < 1 ||
      fromIndex >= property.images.length ||
      toIndex >= property.images.length
    ) {
      return;
    }
    const next = [...property.images];
    [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
    update({ images: next });
  };

  // If already an active owner and not intentionally submitting a new property
  if (roles.includes("owner") && !searchParams.get("new") && !searchParams.get("plan") && !editingId) {
    return (
      <section className="px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
          <h1 className="font-display text-2xl sm:text-3xl text-slate-900">Host access is active</h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-500">
            Manage your listings, availability, calendar, and hosting details from your workspace.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() =>
                void navigateToApplication("host", "/host/dashboard", (to) => navigate(to))
              }
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] inline-flex rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-bold !text-white hover:bg-slate-800 transition cursor-pointer"
            >
              Open host dashboard
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ new: "1", plan: selectedPlanId, cycle: selectedBillingCycle })}
              className="inline-flex rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              + Add another property
            </button>
          </div>
        </div>
      </section>
    );
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("");
    if (!user || !isConfigured) {
      setError("Sign in with Firebase configured to submit your property.");
      toast.error("Sign in with Firebase configured to submit your property.");
      return;
    }
    if (!property.name.trim()) {
      setError("Add a property name.");
      toast.error("Add a property name.");
      return;
    }
    const descriptionError = validatePropertyDescription(property.description);
    if (descriptionError) {
      setError(descriptionError);
      toast.error(descriptionError);
      return;
    }
    if (property.latitude != null || property.longitude != null) {
      const coordCheck = validateIndiaCoordinates(property.latitude, property.longitude);
      if (!coordCheck.valid) {
        setError(coordCheck.message);
        toast.error(coordCheck.message);
        return;
      }
    }
    if (
      property.hasMultipleUnits &&
      (!property.units.length ||
        property.units.some(
          (unit) =>
            !unit.name.trim() ||
            !Number.isInteger(Number(unit.quantity)) ||
            Number(unit.quantity) < 1 ||
            !Number.isInteger(Number(unit.maxGuests)) ||
            Number(unit.maxGuests) < 1 ||
            !Number.isInteger(Number(unit.bedrooms ?? 1)) ||
            Number(unit.bedrooms ?? 1) < 1 ||
            !Number.isInteger(Number(unit.bathrooms ?? 1)) ||
            Number(unit.bathrooms ?? 1) < 1 ||
            !Number.isFinite(Number(unit.pricePerNight)) ||
            Number(unit.pricePerNight) <= 0,
        ))
    ) {
      setError("Add a name, valid capacity, and a nightly price for every unit.");
      toast.error("Add a name, valid capacity, and a nightly price for every unit.");
      return;
    }

    if (property.hasMultipleUnits && totalUnitsUsed > currentPlan.maximumUnits) {
      const msg = `Your ${currentPlan.name} plan permits up to ${currentPlan.maximumUnits} units. Currently you have ${totalUnitsUsed} units configured. Please upgrade plan or adjust units.`;
      setError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const message = `Application for ${property.name}: ${property.description}`;
      if (editingId) {
        await updateOwnerApplication(editingId, message, applicationProfile);
        setStatus("Property application updated successfully.");
        toast.success("Property application updated successfully!");
      } else {
        await applyForOwner(user.uid, message, applicationProfile);
        setStatus("Application submitted. The StayCo review team will verify your listing.");
        toast.success("Property application submitted for review! 60-day free trial will activate on approval.");
      }
      setError("");
      const updatedApplications = await listOwnerApplications(user.uid);
      setApplications(updatedApplications);
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : "Could not submit your property.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveDraft = async () => {
    if (!user || !isConfigured) {
      setError("Sign in to save your draft to your account.");
      toast.error("Sign in to save your draft.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    setStatus("");
    try {
      const id = await saveOwnerApplicationDraft(
        user.uid,
        applicationProfile,
        editingId ?? undefined,
      );
      setSearchParams({ application: id, plan: selectedPlanId, cycle: selectedBillingCycle }, { replace: true });
      setApplications(await listOwnerApplications(user.uid));
      setStatus("Draft saved. You can return later to update it and submit it for review.");
      toast.success("Draft saved successfully to cloud!");
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : "Could not save your draft.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSwitchPlan = (planId: SubscriptionPlanId, cycle: BillingCycle) => {
    setSelectedPlanId(planId);
    setSelectedBillingCycle(cycle);
    setSearchParams(
      (prev) => {
        prev.set("plan", planId);
        prev.set("cycle", cycle);
        return prev;
      },
      { replace: true }
    );
    setShowPlanSwitcher(false);
    toast.info(`Updated to ${SUBSCRIPTION_PLANS[planId].name} (${cycle} billing).`);
  };

  return (
    <section className="min-h-screen bg-slate-50/70 px-3 py-4 sm:px-6 sm:py-6 text-slate-900">
      <div className="mx-auto max-w-4xl space-y-3.5 sm:space-y-4">
        
        {/* Unified Luxury Host Membership & Subscription Status Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-800/20 bg-gradient-to-br from-[#122238] via-[#1b2e4b] to-[#15253e] p-4 sm:p-5 text-white shadow-md">
          {/* Subtle Ambient Brand Glows */}
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-500/15 blur-2xl" />
          <div className="pointer-events-none absolute -left-10 -bottom-10 h-40 w-40 rounded-full bg-emerald-500/15 blur-2xl" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Left Content */}
            <div className="space-y-1.5 sm:space-y-2">
              {/* Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300 border border-amber-400/30">
                  <Sparkles className="h-3 w-3" />
                  <span>StayCo Host Membership</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 border border-emerald-400/30">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>60-Day Free Trial · ₹0 Due Today</span>
                </span>
              </div>

              {/* Title & Price Display with 18% GST added */}
              <div className="flex flex-wrap items-baseline gap-2 sm:gap-3">
                <h2 className="text-lg sm:text-2xl font-black font-display tracking-tight text-white">
                  {currentPlan.name} Plan
                </h2>
                <div className="flex items-baseline gap-1.5 flex-wrap text-amber-400">
                  <span className="text-xl sm:text-2xl font-extrabold font-display">
                    ₹{currentPricing.totalAmount.toLocaleString("en-IN")}
                  </span>
                  <span className="text-xs text-slate-300 font-medium">
                    /{selectedBillingCycle === "annual" ? "year" : "month"}
                  </span>
                  <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 border border-emerald-400/30">
                    incl. 18% GST
                  </span>
                </div>
                {selectedBillingCycle === "annual" && (
                  <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase tracking-wide">
                    Save ~16%
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300">
                Base fee: ₹{currentPricing.baseAmount.toLocaleString("en-IN")} · Your {currentPlan.maximumUnits}-unit plan selection is carried through signup. ₹0 due today.
              </p>

              {/* Core Perks Checklist */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
                <span className="flex items-center gap-1">
                  <Check className="h-3.5 w-3.5 text-emerald-400 stroke-[3]" />
                  <span><strong>0%</strong> StayCo Commission</span>
                </span>
                <span className="flex items-center gap-1">
                  <Check className="h-3.5 w-3.5 text-emerald-400 stroke-[3]" />
                  <span>Up to <strong>{currentPlan.maximumUnits}</strong> bookable units</span>
                </span>
                <span className="flex items-center gap-1">
                  <Check className="h-3.5 w-3.5 text-emerald-400 stroke-[3]" />
                  <span>Unlimited bookings</span>
                </span>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row items-stretch sm:items-center gap-2 shrink-0 self-start md:self-center">
              <button
                type="button"
                onClick={() => setShowPlanSwitcher((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xs transition shadow-2xs cursor-pointer active:scale-95"
              >
                <span>{showPlanSwitcher ? "Hide options" : "Change plan"}</span>
                {showPlanSwitcher ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              <Link
                to="/pricing"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition shadow-xs cursor-pointer active:scale-95"
              >
                <span>Compare plans</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Interactive Compact Plan Switcher (Appears only when clicking 'Change plan') */}
        {showPlanSwitcher && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3 transition-all animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Switch Subscription Tier</h4>
                <p className="text-[11px] text-slate-500">Pick any plan or switch between monthly and annual billing.</p>
              </div>
              <div className="flex rounded-xl bg-slate-100 p-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleSwitchPlan(selectedPlanId, "monthly")}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${selectedBillingCycle === "monthly" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"}`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchPlan(selectedPlanId, "annual")}
                  className={`flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition ${selectedBillingCycle === "annual" ? "bg-emerald-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"}`}
                >
                  <span>Annual</span>
                  <span className="rounded bg-amber-400 px-1 py-0.2 text-[8px] font-extrabold text-slate-950">SAVE 16%</span>
                </button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {(["starter", "growth", "premium"] as SubscriptionPlanId[]).map((planId) => {
                const plan = SUBSCRIPTION_PLANS[planId];
                const isSelected = selectedPlanId === planId;
                const price = calculateSubscriptionPricing(planId, selectedBillingCycle);
                return (
                  <button
                    key={planId}
                    type="button"
                    onClick={() => handleSwitchPlan(planId, selectedBillingCycle)}
                    className={`rounded-xl border p-3 text-left transition flex flex-col justify-between ${isSelected ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-500" : "border-slate-200 bg-white hover:border-slate-300"}`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{plan.name}</span>
                        {isSelected && <span className="text-xs font-bold text-emerald-700">✓ Selected</span>}
                      </div>
                      <div className="mt-1 flex items-baseline gap-1 flex-wrap">
                        <span className="text-base font-extrabold text-slate-900">
                          ₹{price.totalAmount.toLocaleString("en-IN")}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          /{selectedBillingCycle === "annual" ? "yr" : "mo"}
                        </span>
                        <span className="rounded bg-emerald-50 px-1 py-0.2 text-[8px] font-bold text-emerald-700">
                          incl. 18% GST
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Base fee: ₹{price.baseAmount.toLocaleString("en-IN")}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600">Up to <strong>{plan.maximumUnits}</strong> bookable {plan.maximumUnits === 1 ? "unit" : "units"}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. Modern 3-Step Segmented Progress Track */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-3.5 shadow-2xs">
          <div className="grid grid-cols-3 gap-2 sm:gap-3 max-w-2xl mx-auto">
            {/* Step 1: Account */}
            <div className="flex items-center gap-2 sm:gap-2.5 rounded-xl bg-slate-50 p-2 sm:p-2.5 border border-slate-200/70">
              <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-emerald-600 text-white text-xs font-bold shrink-0 shadow-2xs">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </div>
              <div className="min-w-0">
                <span className="block text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Step 1</span>
                <span className="block text-xs font-bold text-slate-800 truncate">Account</span>
              </div>
            </div>

            {/* Step 2: Plan */}
            <div className="flex items-center gap-2 sm:gap-2.5 rounded-xl bg-slate-50 p-2 sm:p-2.5 border border-slate-200/70">
              <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-emerald-600 text-white text-xs font-bold shrink-0 shadow-2xs">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </div>
              <div className="min-w-0">
                <span className="block text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Step 2</span>
                <span className="block text-xs font-bold text-slate-800 truncate">{currentPlan.name} Plan</span>
              </div>
            </div>

            {/* Step 3: Property Details */}
            <div className="flex items-center gap-2 sm:gap-2.5 rounded-xl bg-[#1b2e4b] p-2 sm:p-2.5 text-white shadow-xs">
              <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 text-xs font-black shrink-0">
                3
              </div>
              <div className="min-w-0">
                <span className="block text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-amber-300">In Progress</span>
                <span className="block text-xs font-bold text-white truncate">Property Details</span>
              </div>
            </div>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-500">
            Your account and selected plan are verified with this application. No payment is charged today during your 60-day trial.
          </p>
        </div>

        {/* Header Heading */}
        <div className="pt-1 pb-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9a5b16]">
            Host with StayCo
          </p>
          <h1 className="mt-0.5 font-display text-2xl sm:text-3xl text-slate-900">
            {editingId ? "Edit your property application" : "Tell us about your place"}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Submit one complete property application. Your listing stays private while our platform team verifies and approves it.
          </p>
        </div>

        {/* 4. Complete Property Onboarding Form (Screenshots 3-9) */}
        <form onSubmit={submit} className="space-y-3.5 sm:space-y-4">
          
          {/* Section: Property Type & Name */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">Property type</h2>
            <p className="text-xs text-slate-500">Choose what best describes your property.</p>
            
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {propertyTypes.map(([value, label, icon]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => update({ category: value })}
                  className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-h-[68px] sm:min-h-[76px] rounded-xl border p-2 text-center transition ${property.category === value ? "border-[#1b2e4b] bg-[#1b2e4b] !text-white shadow-2xs" : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"}`}
                >
                  <span className="block text-xl sm:text-2xl" aria-hidden="true">
                    {icon}
                  </span>
                  <span className="mt-1 block text-xs font-semibold">{label}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <FormField id="property-name" label="Property name *">
                <input
                  id="property-name"
                  required
                  value={property.name}
                  placeholder="e.g. Green Valley Farmstay"
                  onChange={(event) => update({ name: event.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
                />
              </FormField>
              <FormField id="property-tagline" label="Tagline">
                <input
                  id="property-tagline"
                  value={property.tagline}
                  placeholder="e.g. Your escape amidst the hills"
                  onChange={(event) => update({ tagline: event.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
                />
              </FormField>
            </div>
          </section>

          {/* Section: Location */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">Where is it located?</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <HostLocationFields city={property.city} state={property.state} onChange={update} />
            </div>
            
            <div className="mt-3">
              <FormField id="property-address" label="Full address *">
                <textarea
                  id="property-address"
                  required
                  rows={2}
                  value={property.address}
                  placeholder="House/Survey No., Village, Taluk..."
                  onChange={(event) => update({ address: event.target.value })}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
                />
              </FormField>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <FormField id="property-postcode" label="Postcode *">
                <input
                  id="property-postcode"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{4,10}"
                  value={property.postcode}
                  placeholder="e.g. 506134"
                  onChange={(event) =>
                    update({ postcode: event.target.value.replace(/[^0-9]/g, "").slice(0, 10) })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
                />
              </FormField>
              <FormField id="property-landmark" label="Nearest landmark">
                <input
                  id="property-landmark"
                  value={property.landmark}
                  placeholder="e.g. 2 km from Madikeri Fort"
                  onChange={(event) => update({ landmark: event.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
                />
              </FormField>
            </div>

            <div className="mt-3.5">
              <Suspense
                fallback={
                  <div className="h-44 w-full grid place-items-center rounded-xl bg-slate-100 text-xs text-slate-500">
                    Loading location picker map...
                  </div>
                }
              >
                <HostLocationPicker
                  latitude={property.latitude}
                  longitude={property.longitude}
                  onChange={update}
                />
              </Suspense>
            </div>
          </section>

          {/* Section: House Rules and Cancellation */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              House rules and cancellation
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <FormField id="house-rules" label="House rules" hint="One rule per line.">
                <textarea
                  id="house-rules"
                  rows={4}
                  value={property.houseRules.join("\n")}
                  placeholder="No smoking&#10;No parties&#10;Quiet hours after 10 PM"
                  onChange={(event) =>
                    update({
                      houseRules: event.target.value
                        .split("\n")
                        .map((rule) => rule.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
                />
              </FormField>
              <FormField id="cancellation-policy" label="Cancellation policy">
                <select
                  id="cancellation-policy"
                  value={property.cancellationPolicy}
                  onChange={(event) =>
                    update({
                      cancellationPolicy: event.target
                        .value as PropertyApplication["cancellationPolicy"],
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                >
                  <option value="">Choose a policy</option>
                  <option value="flexible">
                    Flexible - full refund up to 48 hours before check-in
                  </option>
                  <option value="moderate">
                    Moderate - full refund up to 7 days before check-in
                  </option>
                  <option value="strict">Strict - full refund up to 14 days before check-in</option>
                </select>
              </FormField>
            </div>
          </section>

          {/* Section: Description & Amenities */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Tell guests about your place
            </h2>
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="property-description" className="text-xs font-bold text-slate-700">
                  Description *
                </label>
                <span
                  data-testid="property-description-count"
                  className={`text-[11px] font-medium ${
                    countTrimmedDescriptionChars(property.description) >=
                    MIN_PROPERTY_DESCRIPTION_LENGTH
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {countTrimmedDescriptionChars(property.description)} /{" "}
                  {MIN_PROPERTY_DESCRIPTION_LENGTH} min characters
                </span>
              </div>
              <textarea
                id="property-description"
                required
                rows={3}
                value={property.description}
                placeholder="Describe the property, surroundings, and unique experiences (at least 50 characters)..."
                onChange={(event) => update({ description: event.target.value })}
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white placeholder:text-slate-400"
              />
              {property.description.length > 0 && validatePropertyDescription(property.description) ? (
                <p role="alert" className="mt-1 text-xs font-medium text-rose-700">
                  {validatePropertyDescription(property.description)}
                </p>
              ) : null}
            </div>

            <div className="mt-4">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800">Amenities</h3>
              <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                {amenities.map((amenity) => (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => toggleAmenity(amenity)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${property.amenities.includes(amenity) ? "border-[#1b2e4b] bg-[#1b2e4b] !text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}
                  >
                    {amenity}
                  </button>
                ))}
                {property.amenities
                  .filter((amenity) => !amenities.includes(amenity))
                  .map((amenity) => (
                    <button
                      key={amenity}
                      type="button"
                      onClick={() => toggleAmenity(amenity)}
                      className="rounded-full border border-[#1b2e4b] bg-[#1b2e4b] px-3 py-1 text-xs font-semibold !text-white"
                    >
                      {amenity} <span aria-hidden="true">&times;</span>
                    </button>
                  ))}
              </div>
              
              <div className="mt-2.5 flex gap-2">
                <input
                  aria-label="Custom amenity"
                  value={customAmenity}
                  onChange={(event) => setCustomAmenity(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCustomAmenity();
                    }
                  }}
                  placeholder="Add another amenity"
                  maxLength={60}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={addCustomAmenity}
                  className="rounded-xl border border-[#1b2e4b] px-3.5 py-1.5 text-xs font-bold text-[#1b2e4b] hover:bg-slate-50 shrink-0"
                >
                  Add
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Custom amenities are saved with your listing and become searchable after approval.
              </p>

              <div className="mt-4 border-t border-slate-200 pt-4">
                <HostAddOnsEditor
                  addOns={property.addOns}
                  onChange={(addOns) => update({ addOns })}
                />
              </div>
            </div>
          </section>

          {/* Section: Units, Capacity and Pricing */}
          <section
            aria-label="Units, capacity and pricing"
            className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Units, capacity and pricing
                </h2>
                <p className="text-xs text-slate-500">
                  Does this property have multiple bookable units?
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
                <span>Plan unit capacity:</span>
                <span className="text-[#1b2e4b]">
                  {totalUnitsUsed}/{currentPlan.maximumUnits} used
                </span>
              </div>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={property.hasMultipleUnits === value}
                  onClick={() =>
                    update({
                      hasMultipleUnits: value,
                      units:
                        value && property.units.length === 0
                          ? [
                              {
                                name: "",
                                quantity: 1,
                                bedrooms: 1,
                                bathrooms: 1,
                                maxGuests: Math.max(1, property.guests),
                                pricePerNight: property.basePrice || "3500",
                              },
                            ]
                          : property.units,
                    })
                  }
                  className={`rounded-xl border p-3 text-left transition ${property.hasMultipleUnits === value ? "border-[#1b2e4b] bg-[#1b2e4b] text-white shadow-2xs" : "border-slate-200 bg-white text-slate-900 hover:border-slate-300"}`}
                >
                  <span className="block text-xs font-bold">
                    {value ? "Yes, add separate units" : "No, one property booking"}
                  </span>
                  <span
                    className={`mt-0.5 block text-[11px] ${property.hasMultipleUnits === value ? "text-white/80" : "text-slate-500"}`}
                  >
                    {value
                      ? "Set up named individual units for review."
                      : "Continue with the existing property-level onboarding."}
                  </span>
                </button>
              ))}
            </div>

            {/* Multiple Units Builder */}
            {property.hasMultipleUnits ? (
              <div className="mt-4 rounded-xl bg-slate-50/80 p-3.5 sm:p-4 border border-slate-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900">Individual units</h3>
                    <p className="text-[11px] text-slate-500">
                      Enter capacity and nightly price for each space. {totalUnitsUsed}/{currentPlan.maximumUnits} bookable units used for {currentPlan.name}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addUnit}
                    className="rounded-xl border border-[#1b2e4b] bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-50 shadow-2xs"
                  >
                    + Add unit
                  </button>
                </div>

                {totalUnitsUsed > currentPlan.maximumUnits && (
                  <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 p-2.5 flex items-center gap-2 text-xs text-rose-800">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      Unit limit exceeded ({totalUnitsUsed}/{currentPlan.maximumUnits}). Please adjust unit quantities or{" "}
                      <button
                        type="button"
                        onClick={() => setShowPlanSwitcher(true)}
                        className="font-bold underline hover:text-rose-950"
                      >
                        upgrade your plan
                      </button>.
                    </span>
                  </div>
                )}

                <div className="mt-3 space-y-2.5">
                  {property.units.map((unit, index) => (
                    <div
                      key={index}
                      className="grid gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-3 sm:items-end shadow-2xs"
                    >
                      <FormField id={`unit-name-${index}`} label={`Unit ${index + 1} name *`}>
                        <input
                          id={`unit-name-${index}`}
                          required
                          value={unit.name}
                          placeholder="e.g. 2 BHK Cottage"
                          onChange={(event) => updateUnit(index, { name: event.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                        />
                      </FormField>
                      <FormField id={`unit-quantity-${index}`} label="Quantity">
                        <input
                          id={`unit-quantity-${index}`}
                          required
                          min="1"
                          step="1"
                          type="number"
                          value={unit.quantity}
                          onChange={(event) =>
                            updateUnit(index, {
                              quantity: event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                        />
                      </FormField>
                      <FormField id={`unit-bedrooms-${index}`} label="Bedrooms">
                        <input
                          id={`unit-bedrooms-${index}`}
                          required
                          min="1"
                          step="1"
                          type="number"
                          value={unit.bedrooms ?? ""}
                          onChange={(event) =>
                            updateUnit(index, {
                              bedrooms: event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                        />
                      </FormField>
                      <FormField id={`unit-bathrooms-${index}`} label="Bathrooms">
                        <input
                          id={`unit-bathrooms-${index}`}
                          required
                          min="1"
                          step="1"
                          type="number"
                          value={unit.bathrooms ?? ""}
                          onChange={(event) =>
                            updateUnit(index, {
                              bathrooms: event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                        />
                      </FormField>
                      <FormField id={`unit-guests-${index}`} label="Max guests">
                        <input
                          id={`unit-guests-${index}`}
                          required
                          min="1"
                          type="number"
                          value={unit.maxGuests}
                          onChange={(event) =>
                            updateUnit(index, {
                              maxGuests: event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                        />
                      </FormField>
                      <FormField id={`unit-price-${index}`} label="Price per night (INR)">
                        <input
                          id={`unit-price-${index}`}
                          required
                          min="1"
                          type="number"
                          value={unit.pricePerNight}
                          placeholder={property.basePrice || "3500"}
                          onChange={(event) =>
                            updateUnit(index, { pricePerNight: event.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1b2e4b] focus:bg-white"
                        />
                      </FormField>
                      <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                        <button
                          type="button"
                          disabled={property.units.length === 1}
                          title={property.units.length === 1 ? "At least one unit is required" : undefined}
                          onClick={() =>
                            update({
                              units: property.units.filter((_, unitIndex) => unitIndex !== index),
                            })
                          }
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 disabled:opacity-40"
                        >
                          Remove Unit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Single Unit Capacity */
              <>
                <div className="mt-3 rounded-xl bg-slate-50/80 p-3 sm:p-4 border border-slate-200/80">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">Capacity</h3>
                  <CounterRow
                    label="Bedrooms"
                    value={property.bedrooms}
                    minimum={1}
                    onChange={(bedrooms) => update({ bedrooms })}
                  />
                  <CounterRow
                    label="Bathrooms"
                    value={property.bathrooms}
                    minimum={1}
                    onChange={(bathrooms) => update({ bathrooms })}
                  />
                  <CounterRow
                    label="Max guests"
                    value={property.guests}
                    minimum={1}
                    onChange={(guests) => update({ guests })}
                  />
                </div>
                <div className="mt-3">
                  <FormField id="base-price" label="Base price per night (INR) *">
                    <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
                      <span className="grid w-12 place-items-center border-r border-slate-200 text-xs font-bold text-slate-800">
                        ₹
                      </span>
                      <input
                        id="base-price"
                        required
                        min="1"
                        type="number"
                        inputMode="numeric"
                        value={property.basePrice}
                        placeholder="3500"
                        onChange={(event) => update({ basePrice: event.target.value })}
                        className="min-w-0 flex-1 bg-transparent px-3 py-2 text-xs sm:text-sm text-slate-800 outline-none placeholder:text-slate-400"
                      />
                      <span className="grid w-14 place-items-center text-[11px] text-slate-500">
                        /night
                      </span>
                    </div>
                  </FormField>
                </div>
              </>
            )}

            {/* Booking Settings */}
            <div className="mt-4 border-t border-slate-200 pt-3">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Booking settings{property.hasMultipleUnits ? " for all units" : ""}
              </h3>
              <div className="mt-2.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="weekend-premium" className="text-xs font-semibold text-slate-800">
                    Weekend premium
                  </label>
                  <span className="text-xs font-bold text-slate-900">{property.weekendPremium}%</span>
                </div>
                <input
                  id="weekend-premium"
                  type="range"
                  min="0"
                  max="100"
                  value={property.weekendPremium}
                  onChange={(event) => update({ weekendPremium: Number(event.target.value) })}
                  className="mt-1.5 w-full accent-[#1b2e4b]"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>0%</span>
                  <span>100%</span>
                </div>
              </div>
              <div className="mt-3 rounded-xl bg-slate-50/80 px-3 sm:px-4 border border-slate-200/80">
                <CounterRow
                  label="Minimum nights"
                  value={property.minimumStay}
                  minimum={1}
                  onChange={(minimumStay) => update({ minimumStay })}
                />
                <Toggle
                  label="Instant Book"
                  detail="Guests book without approval"
                  checked={property.instantBook}
                  onChange={(instantBook) => update({ instantBook })}
                />
              </div>
            </div>
          </section>

          {/* Section: Photos */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">Add photos</h2>
                <p className="text-xs text-slate-500">
                  Choose up to four photos for the review team (max 5 MB each).
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600">
                {property.selectedPhotoCount}/4 selected
              </span>
            </div>
            
            <input
              ref={coverFileInput}
              className="hidden"
              tabIndex={-1}
              type="file"
              accept="image/*"
              aria-label="Upload cover photo"
              onChange={(event) => {
                void uploadPhotos(event.target.files, "cover");
                event.currentTarget.value = "";
              }}
            />
            <input
              ref={fileInput}
              className="hidden"
              tabIndex={-1}
              type="file"
              accept="image/*"
              multiple
              aria-label="Upload gallery photos"
              onChange={(event) => {
                void uploadPhotos(event.target.files, "gallery");
                event.currentTarget.value = "";
              }}
            />

            {isNativePlatform() && property.images.length < 4 && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() =>
                    void pickNativePhotos("camera", 1)
                      .then((files) => {
                        if (files.length) void uploadPhotos(files);
                      })
                      .catch((err) => toast.error(err instanceof Error ? err.message : "Camera unavailable."))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs"
                >
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() =>
                    void pickNativePhotos("gallery", Math.max(1, 4 - property.images.length))
                      .then((files) => {
                        if (files.length) void uploadPhotos(files);
                      })
                      .catch((err) => toast.error(err instanceof Error ? err.message : "Gallery unavailable."))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3 py-2 text-xs font-semibold text-white shadow-2xs"
                >
                  <span>Choose from Gallery</span>
                </button>
              </div>
            )}
            
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => {
                const image = property.images[index];
                const isCoverSlot = index === 0;
                return (
                  <div
                    key={image?.id ?? `slot-${index}`}
                    className={`relative flex flex-col overflow-hidden rounded-xl border-2 transition ${
                      isCoverSlot
                        ? "border-[#1b2e4b] bg-slate-50"
                        : "border-dashed border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isUploading || (!isCoverSlot && !image && property.images.length >= 4)}
                      title={
                        isCoverSlot
                          ? image
                            ? "Change cover photo"
                            : "Upload cover photo"
                          : property.images.length >= 4 && !image
                            ? "Maximum 4 photos reached"
                            : "Add gallery photo"
                      }
                      onClick={() => {
                        if (isCoverSlot) {
                          coverFileInput.current?.click();
                        } else {
                          fileInput.current?.click();
                        }
                      }}
                      className="relative grid aspect-square w-full place-items-center overflow-hidden p-2 text-center"
                    >
                      {image ? (
                        <>
                          <img
                            src={image.url}
                            alt={image.name}
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                          {isCoverSlot ? (
                            <span className="absolute left-1.5 top-1.5 rounded-full bg-[#1b2e4b] px-2 py-0.5 text-[10px] font-semibold text-white">
                              Cover
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span>
                          <span className="block text-xl text-slate-800" aria-hidden="true">
                            &#128247;
                          </span>
                          <span className="mt-1 block text-[11px] font-semibold text-slate-700">
                            {isCoverSlot ? "Cover photo" : "Add photo"}
                          </span>
                          {isCoverSlot ? (
                            <span className="mt-0.5 block text-[9px] text-slate-500">
                              1600×900px (16:9), max 10 MB
                            </span>
                          ) : null}
                        </span>
                      )}
                    </button>
                    {image ? (
                      <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-white px-2 py-1 text-[10px] font-semibold">
                        {isCoverSlot ? (
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => coverFileInput.current?.click()}
                            className="text-[#1b2e4b] hover:underline"
                          >
                            Replace
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Move photo ${index + 1} left`}
                              disabled={index <= 1}
                              onClick={() => reorderGalleryPhoto(index, index - 1)}
                              className="rounded px-1 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                            >
                              ←
                            </button>
                            <button
                              type="button"
                              aria-label={`Move photo ${index + 1} right`}
                              disabled={index >= property.images.length - 1}
                              onClick={() => reorderGalleryPhoto(index, index + 1)}
                              className="rounded px-1 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                            >
                              →
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove photo ${index + 1}`}
                          disabled={isUploading}
                          onClick={() => removeOnboardingPhoto(index)}
                          className="text-rose-700 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Photos are selected for curation review. Verified upon listing approval.
            </p>
          </section>

          {/* Section: Review Summary */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">Review summary</h2>
            <dl className="mt-2 divide-y divide-slate-100 text-xs sm:text-sm">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Name</dt>
                <dd className="font-semibold text-slate-900">{property.name || "Not added"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Type</dt>
                <dd className="font-semibold text-slate-900">{property.category}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Location</dt>
                <dd className="font-semibold text-slate-900">
                  {property.city && property.state ? `${property.city}, ${property.state}` : "Not added"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Price</dt>
                <dd className="font-semibold text-slate-900">
                  {applicationProfile.basePrice
                    ? `${property.hasMultipleUnits ? "From " : ""}₹${applicationProfile.basePrice}/night${property.hasMultipleUnits ? " per unit" : ""}`
                    : "Not added"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Selected Plan</dt>
                <dd className="font-semibold text-emerald-800">
                  {currentPlan.name} (₹{currentPricing.totalAmount.toLocaleString("en-IN")}/{selectedBillingCycle === "annual" ? "yr" : "mo"} incl. 18% GST) · 60-Day Free Trial
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Amenities</dt>
                <dd className="font-semibold text-slate-900">{property.amenities.length} selected</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Capacity</dt>
                <dd className="font-semibold text-slate-900">
                  Up to {applicationProfile.guests} guests {property.hasMultipleUnits ? `across ${property.units.length} units` : ""}
                </dd>
              </div>
            </dl>

            {error ? (
              <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700">
                {error}
              </p>
            ) : null}
            {status ? (
              <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-800">
                {status}
              </p>
            ) : null}

            {/* Submission Action Buttons */}
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              {(!editingId || applications.find((item) => item.id === editingId)?.status === "draft") && (
                <button
                  disabled={isSubmitting}
                  type="button"
                  onClick={saveDraft}
                  className="min-h-11 flex-1 rounded-xl border border-[#1b2e4b] bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-900 hover:bg-slate-50 transition disabled:opacity-50"
                >
                  Save Draft
                </button>
              )}
              <button
                disabled={
                  isSubmitting ||
                  !property.name.trim() ||
                  Boolean(validatePropertyDescription(property.description))
                }
                type="submit"
                className="min-h-11 flex-1 rounded-xl bg-[#f58a20] px-4 py-2.5 text-xs sm:text-sm font-bold !text-white hover:bg-[#dc7617] transition shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting
                  ? "Saving property..."
                  : applications.find((item) => item.id === editingId)?.status === "pending"
                    ? "Save property changes"
                    : "Submit for review"}
              </button>
            </div>
            
            <p className="mt-2 text-center text-[11px] text-slate-500">
              Submitting does not publish your listing. A platform administrator will approve it and activate your 60-day trial.
            </p>
          </section>
        </form>

        {/* 5. User Submissions: Properties Under Review (Screenshot 9 Match) */}
        {applications.length ? (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#9a5b16]">
                  Your submissions
                </p>
                <h2 className="mt-0.5 font-display text-xl sm:text-2xl text-slate-900">
                  Properties under review
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchParams({ new: "1", plan: selectedPlanId, cycle: selectedBillingCycle });
                  setProperty(initialProperty);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="rounded-xl border border-slate-300 px-3.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                + Add another
              </button>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {applications.map((application) => {
                const profile = (application.propertyProfile ?? {}) as Record<string, any>;
                const name = typeof profile.name === "string" && profile.name ? profile.name : "Property application";
                const city = typeof profile.city === "string" && profile.city ? profile.city : "Location pending";
                const canManage = ["draft", "pending"].includes(application.status);
                
                return (
                  <article
                    key={application.id}
                    className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50/80 p-3.5 sm:flex-row sm:items-center border border-slate-200/70"
                  >
                    <div>
                      <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-900">
                        {application.status.replace(/_/g, " ")}
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-slate-900">{name}</h3>
                      <p className="text-xs text-slate-500">
                        {city}. StayCo will notify you after review.
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="rounded-full border border-slate-300 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 bg-white">
                        Private
                      </span>
                      {canManage ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchParams({ application: application.id, plan: selectedPlanId, cycle: selectedBillingCycle });
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="text-xs font-bold text-slate-900 underline underline-offset-2 hover:text-blue-800"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!window.confirm("Delete this property application?")) return;
                              void removeOwnerApplication(application.id)
                                .then(() => {
                                  setApplications((items) =>
                                    items.filter((item) => item.id !== application.id),
                                  );
                                  toast.success("Property application deleted.");
                                })
                                .catch((reason) => {
                                  const err = reason instanceof Error ? reason.message : "Could not delete.";
                                  setError(err);
                                  toast.error(err);
                                });
                            }}
                            className="text-xs font-bold text-rose-700 underline underline-offset-2 hover:text-rose-900"
                          >
                            Delete
                          </button>
                        </>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </section>
  );
}
