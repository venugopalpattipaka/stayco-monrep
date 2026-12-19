import { OwnerShell } from "@/layouts/OwnerShell";
import { useAuth } from "@/features/auth/AuthProvider";
import { Link } from "react-router-dom";
import { Modal } from "@/components/Modal";
import { firestore } from "@/lib/firebase";
import { doc, updateDoc, serverTimestamp, collection, getDocs, query, where } from "firebase/firestore";
import {
  getAvailabilityDays,
  getOwnerCalendarUnits,
  saveAvailabilityDay,
  removeAvailabilityOverride,
  type OwnerCalendarUnit,
} from "@/services/calendarService";
import { listOwnerProperties, saveOwnerPropertyChanges } from "@/services/ownerService";
import { getSupervisorAssignedProperties, getSupervisorBookings } from "@/services/propertyStaffService";
import { indiaDateRange } from "@/utils/indiaDate";
import { useEffect, useState, useMemo } from "react";
import type { AvailabilityDayDocument, OwnerPropertyDraft } from "@/types/firestore";
import { toast } from "sonner";
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Tag,
  CheckCircle2,
  RefreshCw,
  Unlock,
  Trash2,
  Pencil,
  SlidersHorizontal,
  ExternalLink,
} from "lucide-react";
import { ICalSyncModal } from "@/components/ICalSyncModal";

const availabilityCache = new Map<string, AvailabilityDayDocument[]>();

export function OwnerCalendarPage() {
  const { user, roles } = useAuth();
  const isHost = roles.includes("owner");
  const isSupervisor = roles.includes("supervisor") && !isHost;

  const [properties, setProperties] = useState<OwnerPropertyDraft[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [inventoryUnits, setInventoryUnits] = useState<OwnerCalendarUnit[]>([]);
  const [date, setDate] = useState("");
  const [days, setDays] = useState<AvailabilityDayDocument[]>([]);
  const [propertyBookings, setPropertyBookings] = useState<any[]>([]);
  const [price, setPrice] = useState("");
  const [minimumStay, setMinimumStay] = useState("");
  const [bookingDetailsName, setBookingDetailsName] = useState("");
  const [bookingPurpose, setBookingPurpose] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [iCalModalOpen, setICalModalOpen] = useState(false);
  const [overrideFilter, setOverrideFilter] = useState<"all" | "held" | "rate">("all");
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [modalUnitName, setModalUnitName] = useState("");
  const [modalBasePrice, setModalBasePrice] = useState("");
  const [modalMinimumStay, setModalMinimumStay] = useState("1");
  const [modalMaxGuests, setModalMaxGuests] = useState("2");
  const [modalBedrooms, setModalBedrooms] = useState("1");
  const [modalBeds, setModalBeds] = useState("1");
  const [modalBathrooms, setModalBathrooms] = useState("1");
  const [isSavingUnit, setIsSavingUnit] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      const hasOwnerAccess =
        roles.includes("owner") ||
        roles.includes("super_admin") ||
        roles.includes("operations_admin");
      let items: OwnerPropertyDraft[] = [];
      if (hasOwnerAccess) {
        try {
          items = await listOwnerProperties(user.uid);
        } catch {
          items = [];
        }
      }
      if (items.length === 0 || roles.includes("supervisor")) {
        try {
          const supRes = await getSupervisorAssignedProperties();
          if (supRes.properties && supRes.properties.length > 0) {
            const existingIds = new Set(items.map((i) => i.id));
            const newProps = (supRes.properties as any[])
              .filter((p) => !existingIds.has(p.id))
              .map((p) => ({
                ...p,
                name: p.name || p.title || "StayCo Stay",
              }));
            items = [...items, ...newProps];
          }
        } catch {
          // ignore
        }
      }
      if (!active) return;
      setProperties(items);
      if (items.length > 0) {
        setPropertyId((prev) => prev || items[0].id);
        setUnitId((prev) => prev || (items[0]?.units?.length ? `${items[0].id}_unit_1_1` : items[0].id));
      }
    })();
    return () => {
      active = false;
    };
  }, [user, roles]);

  useEffect(() => {
    if (!propertyId) return;
    void getOwnerCalendarUnits(propertyId)
      .then(setInventoryUnits)
      .catch(() => setInventoryUnits([]));
  }, [propertyId]);

  useEffect(() => {
    if (!propertyId) return;
    const cached = availabilityCache.get(propertyId);
    if (cached) setDays(cached);
    void getAvailabilityDays(propertyId)
      .then((fetchedDays) => {
        availabilityCache.set(propertyId, fetchedDays);
        setDays(fetchedDays);
      })
      .catch(() => {
        if (!cached) setDays([]);
      });
  }, [propertyId]);

  // Load real-time confirmed & active bookings for the property to validate and display booked dates
  useEffect(() => {
    if (!propertyId) {
      setPropertyBookings([]);
      return;
    }
    let active = true;

    const loadBookings = async () => {
      const hasOwnerAccess =
        roles.includes("owner") ||
        roles.includes("super_admin") ||
        roles.includes("operations_admin");
      if (firestore && hasOwnerAccess) {
        try {
          const q = query(
            collection(firestore, "bookings"),
            where("propertyId", "==", propertyId),
          );
          const snap = await getDocs(q);
          if (active) {
            const bks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setPropertyBookings(bks);
            return;
          }
        } catch {
          // Fallback for restricted queries
        }
      }

      try {
        const res = await getSupervisorBookings(propertyId);
        if (active && res.bookings) {
          setPropertyBookings(res.bookings);
        }
      } catch {
        if (active) setPropertyBookings([]);
      }
    };

    void loadBookings();
    return () => {
      active = false;
    };
  }, [propertyId, roles]);

  const selectedProperty = properties.find((property) => property.id === propertyId);

  const hasMultipleUnits = useMemo(() => {
    if (inventoryUnits.length > 1) return true;
    if (selectedProperty?.units && selectedProperty.units.length > 1) return true;
    const totalQty =
      selectedProperty?.units?.reduce((total, u) => total + Math.max(1, u.quantity || 1), 0) ?? 0;
    return totalQty > 1;
  }, [inventoryUnits, selectedProperty]);

  const draftUnitOptions =
    selectedProperty?.units?.flatMap((unit, unitIndex) =>
      Array.from({ length: Math.max(1, unit.quantity) }, (_, quantityIndex) => ({
        id: `${propertyId}_unit_${unitIndex + 1}_${quantityIndex + 1}`,
        name: `${unit.name || `Unit ${unitIndex + 1}`}${unit.quantity > 1 ? ` #${quantityIndex + 1}` : ""}`,
      })),
    ) ?? [{ id: propertyId, name: "Default unit" }];

  const entirePropertyId = `${propertyId}_entire_property`;
  const unitOptions = inventoryUnits.length
    ? [{ id: entirePropertyId, name: "Entire property (all units)" }, ...inventoryUnits]
    : draftUnitOptions;

  const fallbackUnitId = inventoryUnits[0]?.id ?? unitOptions[0]?.id ?? propertyId;
  const activeUnitId = unitOptions.some((unit) => unit.id === unitId) ? unitId : fallbackUnitId;
  const entirePropertySelected = activeUnitId === entirePropertyId;

  const unitDays = useMemo(() => {
    if (entirePropertySelected) {
      return days.filter((item) => inventoryUnits.some((unit) => unit.id === item.unitId));
    }
    return days.filter(
      (item) => item.unitId === activeUnitId || (!item.unitId && activeUnitId === propertyId),
    );
  }, [days, entirePropertySelected, inventoryUnits, activeUnitId, propertyId]);

  // Index active bookings across stay dates
  const bookedDatesMap = useMemo(() => {
    const map = new Map<
      string,
      {
        booking: any;
        isCheckIn: boolean;
        isCheckOut: boolean;
        isStayNight: boolean;
      }
    >();

    for (const b of propertyBookings) {
      if (!["confirmed", "payment_pending", "checked_in"].includes(b.status)) continue;
      if (!b.checkIn || !b.checkOut) continue;

      // Filter by unit if a specific unit is active
      if (!entirePropertySelected && activeUnitId !== propertyId) {
        const hasUnitMatch =
          b.unitId === activeUnitId ||
          (Array.isArray(b.unitSelections) &&
            b.unitSelections.some((sel: any) => sel?.unitId === activeUnitId));
        if ((b.unitId || (Array.isArray(b.unitSelections) && b.unitSelections.length > 0)) && !hasUnitMatch) {
          continue;
        }
      }

      try {
        const stayDates = indiaDateRange(b.checkIn, b.checkOut);
        for (const d of stayDates) {
          map.set(d, {
            booking: b,
            isCheckIn: d === b.checkIn,
            isCheckOut: false,
            isStayNight: true,
          });
        }
        if (!map.has(b.checkOut)) {
          map.set(b.checkOut, {
            booking: b,
            isCheckIn: false,
            isCheckOut: true,
            isStayNight: false,
          });
        }
      } catch {
        let cur = new Date(`${b.checkIn}T00:00:00Z`);
        const end = new Date(`${b.checkOut}T00:00:00Z`);
        while (cur < end) {
          const dStr = cur.toISOString().slice(0, 10);
          map.set(dStr, {
            booking: b,
            isCheckIn: dStr === b.checkIn,
            isCheckOut: false,
            isStayNight: true,
          });
          cur.setUTCDate(cur.getUTCDate() + 1);
        }
      }
    }
    return map;
  }, [propertyBookings, entirePropertySelected, activeUnitId, propertyId]);

  // Merge manual availability overrides with confirmed guest reservations
  const effectiveUnitDays = useMemo(() => {
    const merged = new Map<string, AvailabilityDayDocument & { booking?: any }>();

    for (const item of unitDays) {
      merged.set(item.date, { ...item });
    }

    for (const [dStr, info] of bookedDatesMap.entries()) {
      if (info.isStayNight) {
        const existing = merged.get(dStr);
        merged.set(dStr, {
          id: existing?.id || `booking_${info.booking.id}_${dStr}`,
          propertyId,
          unitId: info.booking.unitId || activeUnitId,
          date: dStr,
          status: "booked",
          price: existing?.price,
          minimumStay: existing?.minimumStay,
          bookingDetailsName: info.booking.guestDetails?.fullName || "Confirmed Guest",
          bookingPurpose: info.booking.bookingReference
            ? `Booking Ref: ${info.booking.bookingReference}`
            : "Confirmed StayCo Booking",
          booking: info.booking,
        } as any);
      }
    }

    return Array.from(merged.values());
  }, [unitDays, bookedDatesMap, propertyId, activeUnitId]);

  const selected = effectiveUnitDays.find((item) => item.date === date);

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const monthLabel = calendarMonth.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  const firstWeekday = new Date(year, month, 1).getDay();
  const monthLength = new Date(year, month + 1, 0).getDate();

  const todayStr = useMemo(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  }, []);

  const activeUnitInfo = useMemo(() => {
    if (!selectedProperty) return null;
    if (entirePropertySelected) {
      return {
        id: entirePropertyId,
        unitIndex: -1,
        name: "Entire Property (All Units)",
        rawName: selectedProperty.name,
        price: selectedProperty.basePrice || 0,
        guests: selectedProperty.guests || 1,
        bedrooms: selectedProperty.bedrooms || 0,
        beds: selectedProperty.beds || 1,
        bathrooms: selectedProperty.bathrooms || 1,
        minimumStay: selectedProperty.minimumStay || 1,
        isEntire: true,
      };
    }
    if (selectedProperty.units && selectedProperty.units.length > 0) {
      const invUnit = inventoryUnits.find((u) => u.id === activeUnitId);
      const optName = unitOptions.find((u) => u.id === activeUnitId)?.name || invUnit?.name || "";
      const baseOptName = optName.replace(/\s*#\d+$/, "").trim().toLowerCase();

      let matchedIndex = selectedProperty.units.findIndex((u) => {
        const uName = (u.name || "").trim().toLowerCase();
        return (
          (invUnit?.unitTypeId && (u as any).unitTypeId === invUnit.unitTypeId) ||
          (uName && baseOptName && (uName === baseOptName || baseOptName.includes(uName) || uName.includes(baseOptName)))
        );
      });
      if (matchedIndex < 0) {
        const match = activeUnitId.match(/_unit_(\d+)_/);
        matchedIndex = match ? Math.max(0, parseInt(match[1], 10) - 1) : 0;
      }
      const unit = selectedProperty.units[matchedIndex] || selectedProperty.units[0];
      return {
        id: activeUnitId,
        unitIndex: matchedIndex,
        name: optName || unit.name,
        rawName: unit.name,
        price: unit.pricePerNight || invUnit?.pricePerNight || selectedProperty.basePrice || 0,
        guests: unit.maxGuests || invUnit?.maxGuests || selectedProperty.guests || 1,
        bedrooms: unit.bedrooms ?? invUnit?.bedrooms ?? selectedProperty.bedrooms ?? 1,
        beds: unit.beds ?? invUnit?.beds ?? selectedProperty.beds ?? 1,
        bathrooms: unit.bathrooms ?? invUnit?.bathrooms ?? selectedProperty.bathrooms ?? 1,
        minimumStay: selectedProperty.minimumStay || 1,
        isEntire: false,
      };
    }
    return {
      id: propertyId,
      unitIndex: -1,
      name: selectedProperty.name || "Default Unit",
      rawName: selectedProperty.name,
      price: selectedProperty.basePrice || 0,
      guests: selectedProperty.guests || 1,
      bedrooms: selectedProperty.bedrooms || 0,
      beds: selectedProperty.beds || 1,
      bathrooms: selectedProperty.bathrooms || 1,
      minimumStay: selectedProperty.minimumStay || 1,
      isEntire: false,
    };
  }, [selectedProperty, entirePropertySelected, entirePropertyId, activeUnitId, unitOptions, inventoryUnits, propertyId]);

  useEffect(() => {
    if (activeUnitInfo && isUnitModalOpen) {
      setModalUnitName(activeUnitInfo.rawName || activeUnitInfo.name);
      setModalBasePrice(String(activeUnitInfo.price || ""));
      setModalMinimumStay(String(activeUnitInfo.minimumStay || 1));
      setModalMaxGuests(String(activeUnitInfo.guests || 2));
      setModalBedrooms(String(activeUnitInfo.bedrooms || 1));
      setModalBeds(String(activeUnitInfo.beds || 1));
      setModalBathrooms(String(activeUnitInfo.bathrooms || 1));
    }
  }, [activeUnitInfo, isUnitModalOpen]);

  const handleSaveUnitSettings = async () => {
    if (!selectedProperty || !user) return;
    setIsSavingUnit(true);
    try {
      const priceNum = Number(modalBasePrice);
      if (!priceNum || priceNum <= 0) {
        throw new Error("Please enter a valid base nightly price.");
      }

      if (selectedProperty.units && selectedProperty.units.length > 0 && !activeUnitInfo?.isEntire) {
        const targetIndex = activeUnitInfo?.unitIndex ?? 0;
        const updatedUnits = selectedProperty.units.map((u, i) => {
          if (i === targetIndex) {
            return {
              ...u,
              name: modalUnitName.trim() || u.name,
              pricePerNight: priceNum,
              maxGuests: Math.max(1, Number(modalMaxGuests) || u.maxGuests),
              bedrooms: Math.max(0, Number(modalBedrooms) || u.bedrooms),
              beds: Math.max(1, Number(modalBeds) || u.beds),
              bathrooms: Math.max(1, Number(modalBathrooms) || u.bathrooms),
            };
          }
          return u;
        });

        if (selectedProperty.status === "approved" || selectedProperty.status === "published") {
          await saveOwnerPropertyChanges(
            propertyId,
            user.uid,
            { units: updatedUnits },
            false,
          );
          toast.success(`Unit update submitted for ${modalUnitName}!`);
        } else {
          await updateDoc(doc(firestore!, "properties", propertyId), {
            units: updatedUnits,
            updatedAt: serverTimestamp(),
          });
          toast.success(`Unit ${modalUnitName} updated! Base rate is ₹${priceNum}/night.`);
        }
      } else {
        const changes = {
          name: modalUnitName.trim() || selectedProperty.name,
          basePrice: priceNum,
          minimumStay: Math.max(1, Number(modalMinimumStay) || selectedProperty.minimumStay || 1),
          guests: Math.max(1, Number(modalMaxGuests) || selectedProperty.guests || 1),
          bedrooms: Math.max(0, Number(modalBedrooms) || selectedProperty.bedrooms || 0),
          beds: Math.max(1, Number(modalBeds) || selectedProperty.beds || 1),
          bathrooms: Math.max(1, Number(modalBathrooms) || selectedProperty.bathrooms || 1),
        };

        if (selectedProperty.status === "approved" || selectedProperty.status === "published") {
          await saveOwnerPropertyChanges(propertyId, user.uid, changes, false);
          toast.success(`Listing updates submitted.`);
        } else {
          await updateDoc(doc(firestore!, "properties", propertyId), {
            ...changes,
            updatedAt: serverTimestamp(),
          });
          toast.success(`Unit & property settings updated! Base rate is ₹${priceNum}/night.`);
        }
      }

      const refreshed = await listOwnerProperties(user.uid);
      setProperties(refreshed);
      setIsUnitModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update unit settings.";
      toast.error(msg);
    } finally {
      setIsSavingUnit(false);
    }
  };

  const calendarCells = useMemo(() => {
    return Array.from({ length: firstWeekday + monthLength }, (_, index) => {
      if (index < firstWeekday) return null;
      const dayNumber = index - firstWeekday + 1;
      const dayDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
      return {
        dayNumber,
        dayDate,
        record: effectiveUnitDays.find((item) => item.date === dayDate),
        bookingInfo: bookedDatesMap.get(dayDate),
        isToday: dayDate === todayStr,
        isPast: dayDate < todayStr,
      };
    });
  }, [firstWeekday, monthLength, year, month, effectiveUnitDays, bookedDatesMap, todayStr]);

  const statusLabel = (status?: string, blockedByHost?: boolean) => {
    if (status === "booked") return "Booked";
    if (blockedByHost || status === "held") return "Blocked";
    return "Available";
  };

  const selectDate = (dayDate: string, record?: AvailabilityDayDocument) => {
    if (dayDate < todayStr) return; // Past dates are disabled
    setDate(dayDate);
    setPrice(record?.price ? String(record.price) : "");
    setMinimumStay(record?.minimumStay ? String(record.minimumStay) : "");
    setBookingDetailsName(record?.bookingDetailsName ?? "");
    setBookingPurpose(record?.bookingPurpose ?? "");
  };

  const save = async (status: "available" | "held") => {
    if (!propertyId || !date || date < todayStr || selected?.status === "booked") return;
    setIsSaving(true);
    try {
      if (
        inventoryUnits.length &&
        (entirePropertySelected || inventoryUnits.some((unit) => unit.id === activeUnitId))
      ) {
        const targetUnits = entirePropertySelected
          ? inventoryUnits
          : inventoryUnits.filter((unit) => unit.id === activeUnitId);

        await Promise.all(
          targetUnits.map((unit) =>
            saveAvailabilityDay(propertyId, unit.id, date, {
              status,
              price: price ? Number(price) : null,
              minimumStay: minimumStay ? Number(minimumStay) : null,
              bookingDetailsName: bookingDetailsName || null,
              bookingPurpose: bookingPurpose || null,
            }),
          ),
        );
      } else {
        await saveAvailabilityDay(propertyId, activeUnitId, date, {
          status,
          price: price ? Number(price) : null,
          minimumStay: minimumStay ? Number(minimumStay) : null,
          bookingDetailsName: bookingDetailsName || null,
          bookingPurpose: bookingPurpose || null,
        });
      }
      const refreshed = await getAvailabilityDays(propertyId);
      setDays(refreshed);
      const saved = refreshed.find((item) => item.date === date && item.unitId === activeUnitId);
      if (status === "held" && saved?.status !== "held") {
        throw new Error("The date could not be blocked.");
      }
      const successMsg =
        status === "held"
          ? `Date ${date} has been blocked from guest booking.`
          : `Date ${date} is now set to available.`;
      toast.success(successMsg);
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "The availability change could not be saved.";
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const formatDateLabel = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString("en-IN", {
        month: "short",
        day: "numeric",
        weekday: "short",
      });
    } catch {
      return dateStr;
    }
  };

  const handleUnblock = async (targetDate: string, targetUnitId?: string) => {
    if (!propertyId || !targetDate || targetDate < todayStr) return;
    setIsSaving(true);
    try {
      const effectiveUnitId = targetUnitId ?? activeUnitId;
      if (
        inventoryUnits.length &&
        (effectiveUnitId === entirePropertyId || inventoryUnits.some((unit) => unit.id === effectiveUnitId))
      ) {
        const targetUnits =
          effectiveUnitId === entirePropertyId
            ? inventoryUnits
            : inventoryUnits.filter((unit) => unit.id === effectiveUnitId);

        await Promise.all(
          targetUnits.map((unit) =>
            saveAvailabilityDay(propertyId, unit.id, targetDate, {
              status: "available",
              blockReason: null,
              bookingPurpose: null,
              bookingDetailsName: null,
            }),
          ),
        );
      } else {
        await saveAvailabilityDay(propertyId, effectiveUnitId, targetDate, {
          status: "available",
          blockReason: null,
          bookingPurpose: null,
          bookingDetailsName: null,
        });
      }

      const refreshed = await getAvailabilityDays(propertyId);
      availabilityCache.set(propertyId, refreshed);
      setDays(refreshed);

      if (date === targetDate) {
        setBookingPurpose("");
        setBookingDetailsName("");
      }
      toast.success(`Date ${targetDate} has been unblocked and is now open for bookings.`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Could not unblock date.";
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetPricing = async (targetDate: string, targetUnitId?: string) => {
    if (!propertyId || !targetDate || targetDate < todayStr) return;
    setIsSaving(true);
    try {
      const effectiveUnitId = targetUnitId ?? activeUnitId;
      const currentDoc = days.find(
        (d) => d.date === targetDate && (d.unitId === effectiveUnitId || !d.unitId),
      );
      const currentStatus = currentDoc?.status === "held" ? "held" : "available";

      if (
        inventoryUnits.length &&
        (effectiveUnitId === entirePropertyId || inventoryUnits.some((unit) => unit.id === effectiveUnitId))
      ) {
        const targetUnits =
          effectiveUnitId === entirePropertyId
            ? inventoryUnits
            : inventoryUnits.filter((unit) => unit.id === effectiveUnitId);

        await Promise.all(
          targetUnits.map((unit) =>
            saveAvailabilityDay(propertyId, unit.id, targetDate, {
              status: currentStatus,
              price: null,
              minimumStay: null,
            }),
          ),
        );
      } else {
        await saveAvailabilityDay(propertyId, effectiveUnitId, targetDate, {
          status: currentStatus,
          price: null,
          minimumStay: null,
        });
      }

      const refreshed = await getAvailabilityDays(propertyId);
      availabilityCache.set(propertyId, refreshed);
      setDays(refreshed);

      if (date === targetDate) {
        setPrice("");
        setMinimumStay("");
      }
      toast.success(`Custom price and minimum stay reset to base rates for ${targetDate}.`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Could not reset pricing.";
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearAllOverrides = async (targetDate: string, targetUnitId?: string) => {
    if (!propertyId || !targetDate || targetDate < todayStr) return;
    setIsSaving(true);
    try {
      const effectiveUnitId = targetUnitId ?? activeUnitId;
      if (
        inventoryUnits.length &&
        (effectiveUnitId === entirePropertyId || inventoryUnits.some((unit) => unit.id === effectiveUnitId))
      ) {
        const targetUnits =
          effectiveUnitId === entirePropertyId
            ? inventoryUnits
            : inventoryUnits.filter((unit) => unit.id === effectiveUnitId);

        await Promise.all(
          targetUnits.map((unit) => removeAvailabilityOverride(propertyId, unit.id, targetDate)),
        );
      } else {
        await removeAvailabilityOverride(propertyId, effectiveUnitId, targetDate);
      }

      const refreshed = await getAvailabilityDays(propertyId);
      availabilityCache.set(propertyId, refreshed);
      setDays(refreshed);

      if (date === targetDate) {
        setPrice("");
        setMinimumStay("");
        setBookingPurpose("");
        setBookingDetailsName("");
      }
      toast.success(`All overrides removed for ${targetDate}. Restored to default calendar availability.`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Could not clear overrides.";
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  // List of active future blocked or custom price overrides
  const customOverrides = useMemo(() => {
    return effectiveUnitDays
      .filter(
        (item) =>
          item.date >= todayStr &&
          (item.status === "held" || (item.price && item.price > 0) || item.minimumStay),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [effectiveUnitDays, todayStr]);

  const heldCount = useMemo(
    () => customOverrides.filter((item) => item.status === "held").length,
    [customOverrides],
  );

  const rateCount = useMemo(
    () =>
      customOverrides.filter((item) => (item.price && item.price > 0) || item.minimumStay).length,
    [customOverrides],
  );

  const filteredOverrides = useMemo(() => {
    if (overrideFilter === "held") return customOverrides.filter((item) => item.status === "held");
    if (overrideFilter === "rate")
      return customOverrides.filter((item) => (item.price && item.price > 0) || item.minimumStay);
    return customOverrides;
  }, [customOverrides, overrideFilter]);

  return (
    <OwnerShell title="Availability & Rate Calendar">
      <div className="space-y-6">
        {/* Top Control Bar: Property & Unit Hub with Live Specs, Real-Time Unit Management & Single-Row Legend */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Property & Unit Controls */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {/* Property Indicator / Switcher */}
              <div className="flex min-w-0 max-w-full items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1b2e4b]">
                  <Building2 className="h-4 w-4" />
                </div>
                {properties.length > 1 ? (
                  <select
                    id="calendar-property-select"
                    aria-label="Select Property"
                    value={propertyId}
                    onChange={(event) => {
                      const nextPropertyId = event.target.value;
                      const nextProperty = properties.find((p) => p.id === nextPropertyId);
                      setPropertyId(nextPropertyId);
                      setUnitId(
                        nextProperty?.units?.length ? `${nextPropertyId}_unit_1_1` : nextPropertyId,
                      );
                      setDate("");
                    }}
                    className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-2xs hover:border-[#1b2e4b] focus:border-[#1b2e4b] focus:outline-none sm:text-sm"
                  >
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || "Untitled listing"}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-sm font-bold text-slate-900">
                    {selectedProperty?.name || "StayCo Stay"}
                  </span>
                )}
              </div>

              {/* Vertical divider */}
              <div className="hidden h-5 w-px bg-slate-200 sm:block" />

              {/* Unit Selector (if multi-unit) */}
              {hasMultipleUnits && (
                <div className="flex min-w-0 max-w-full items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <Home className="h-4 w-4" />
                  </div>
                  <select
                    id="calendar-unit-select"
                    aria-label="Select Unit"
                    value={activeUnitId}
                    onChange={(event) => {
                      setUnitId(event.target.value);
                      setDate("");
                    }}
                    className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-2xs hover:border-[#1b2e4b] focus:border-[#1b2e4b] focus:outline-none sm:text-sm"
                  >
                    {unitOptions.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Live Unit Baseline Specs Chip */}
              {activeUnitInfo && (
                <div className="hidden md:inline-flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                  {!isSupervisor && (
                    <>
                      <span className="flex items-center gap-0.5 font-bold text-slate-900">
                        <IndianRupee className="h-3 w-3 text-slate-500" />
                        ₹{activeUnitInfo.price}/night
                      </span>
                      <span className="text-slate-300">·</span>
                    </>
                  )}
                  <span>{activeUnitInfo.guests} Guests</span>
                  <span className="text-slate-300">·</span>
                  <span>{activeUnitInfo.bedrooms} BR</span>
                </div>
              )}

              {/* Edit Unit Settings & Listing Controls (Owner only) */}
              {!isSupervisor && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsUnitModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#1b2e4b] shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition cursor-pointer active:scale-98"
                    title="Edit base price, capacity, and unit settings"
                  >
                    <Pencil className="h-3.5 w-3.5 text-blue-600" />
                    <span>Edit Unit</span>
                  </button>

                  <Link
                    to={`/host/properties/${propertyId}/edit`}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                    title="Manage photos, amenities, and full listing details"
                  >
                    <SlidersHorizontal className="h-3 w-3 shrink-0" />
                    <span>Manage Listing</span>
                  </Link>
                </>
              )}
            </div>

            {/* Right: Modern Single-Row Status Legend */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <span className="h-2 w-2 rounded-full bg-slate-400" />
                Past
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200/80">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 border border-amber-200/80">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Blocked
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 border border-rose-200/80">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Booked
              </span>
            </div>
          </div>
        </div>

        {/* 2-Column Responsive Workspace */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Column: Calendar Grid (8 cols) */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:p-5">
              {/* Month Switcher Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="h-5 w-5 shrink-0 text-[#1b2e4b]" />
                  <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">{monthLabel}</h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!isSupervisor && (
                    <button
                      type="button"
                      onClick={() => setICalModalOpen(true)}
                      className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-98 cursor-pointer"
                      title="Sync with Airbnb, Booking.com, and iCal"
                    >
                      <RefreshCw className="h-3 w-3 shrink-0 text-blue-600" />
                      <span>Sync iCal</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date())}
                    className="min-h-[36px] shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="mt-4 grid grid-cols-7 gap-0.5 text-center text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 sm:gap-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                  <span key={day} className="truncate py-1">
                    {day}
                  </span>
                ))}
              </div>

              {/* Calendar Grid Cells */}
              <div className="mt-2 grid grid-cols-7 gap-0.5 sm:gap-2">
                {calendarCells.map((cell, index) =>
                  cell ? (
                    <button
                      key={cell.dayDate}
                      type="button"
                      disabled={cell.isPast}
                      aria-disabled={cell.isPast}
                      onClick={() => {
                        if (cell.isPast) return;
                        selectDate(cell.dayDate, cell.record);
                      }}
                      className={`group relative flex min-h-[54px] min-w-0 flex-col justify-between overflow-hidden rounded-lg border p-1 text-left transition sm:min-h-[82px] sm:rounded-xl sm:p-2 ${
                        cell.isPast
                          ? "border-slate-100 bg-slate-100/50 opacity-40 cursor-not-allowed select-none"
                          : date === cell.dayDate
                            ? "border-[#1b2e4b] bg-blue-50/50 ring-2 ring-[#1b2e4b] ring-offset-1"
                            : cell.record?.status === "booked"
                              ? "border-rose-200 bg-rose-50/60 hover:border-rose-300"
                              : cell.record?.status === "held"
                                ? "border-amber-200 bg-amber-50/60 hover:border-amber-300"
                                : "border-slate-200 bg-emerald-50/20 hover:border-emerald-300 hover:bg-emerald-50/40"
                      }`}
                    >
                      {/* Top row: day number + indicator */}
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            cell.isPast
                              ? "text-slate-400 font-normal"
                              : cell.isToday
                                ? "bg-[#1b2e4b] text-white"
                                : date === cell.dayDate
                                  ? "bg-blue-200 text-[#1b2e4b]"
                                  : "text-slate-800"
                          }`}
                        >
                          {cell.dayNumber}
                        </span>

                        {cell.isPast ? null : cell.record?.status === "booked" ? (
                          <Lock className="h-3 w-3 text-rose-600" />
                        ) : cell.record?.status === "held" ? (
                          <ShieldAlert className="h-3 w-3 text-amber-600" />
                        ) : null}
                      </div>

                      {/* Bottom status badge / custom price */}
                      <div className="mt-1 space-y-0.5">
                        {cell.isPast ? (
                          <span className="block truncate text-[10px] font-medium text-slate-400">
                            Past
                          </span>
                        ) : (
                          <>
                            {cell.record?.price ? (
                              <span className="block truncate text-[10px] font-bold text-slate-700">
                                ₹{cell.record.price}
                              </span>
                            ) : null}
                            <span
                              className={`block truncate text-[9px] font-semibold tracking-tight sm:text-[10px] sm:uppercase sm:tracking-wider ${
                                cell.record?.status === "booked"
                                  ? "text-rose-700"
                                  : cell.record?.status === "held"
                                    ? "text-amber-700"
                                    : "text-emerald-700"
                              }`}
                            >
                              <span className="hidden sm:inline">
                                {statusLabel(cell.record?.status, cell.record?.blockReason === "owner")}
                              </span>
                              <span className="sm:hidden">
                                {cell.record?.status === "booked"
                                  ? "Booked"
                                  : cell.record?.status === "held" || cell.record?.blockReason === "owner"
                                    ? "Block"
                                    : "Free"}
                              </span>
                            </span>
                            {cell.record?.status === "booked" && cell.record?.bookingDetailsName && (
                              <span className="block truncate text-[9px] font-medium text-slate-500">
                                {cell.record.bookingDetailsName}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </button>
                  ) : (
                    <div
                      key={`empty-${index}`}
                      className="min-h-[68px] rounded-xl bg-slate-50/40 sm:min-h-[82px]"
                    />
                  ),
                )}
              </div>
            </section>

            {/* Overridden Dates List for quick review & real-time management */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#1b2e4b]" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Active Blocks & Custom Pricing Overrides
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Live controls for {entirePropertySelected ? "entire property" : "selected unit"}. Updates immediately reflect on search and guest booking.
                  </p>
                </div>

                {/* Filter Tabs */}
                {customOverrides.length > 0 && (
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setOverrideFilter("all")}
                      className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                        overrideFilter === "all"
                          ? "bg-white text-slate-900 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      All ({customOverrides.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverrideFilter("held")}
                      className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                        overrideFilter === "held"
                          ? "bg-white text-amber-700 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-amber-700"
                      }`}
                    >
                      Blocked ({heldCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverrideFilter("rate")}
                      className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                        overrideFilter === "rate"
                          ? "bg-white text-blue-700 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-blue-700"
                      }`}
                    >
                      Custom Rates ({rateCount})
                    </button>
                  </div>
                )}
              </div>

              {customOverrides.length === 0 ? (
                <div className="py-8 text-center">
                  <Sparkles className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">No active blocks or custom pricing</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Standard listing pricing and open availability apply to all upcoming dates.
                  </p>
                </div>
              ) : filteredOverrides.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No {overrideFilter === "held" ? "blocked dates" : "custom pricing overrides"} found.
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {filteredOverrides.map((ovr) => {
                    const isHeld = ovr.status === "held";
                    const hasCustomPricing = Boolean(ovr.price && ovr.price > 0);
                    const hasCustomStay = Boolean(ovr.minimumStay && ovr.minimumStay > 0);

                    return (
                      <div
                        key={ovr.id ?? `${ovr.unitId || "prop"}_${ovr.date}`}
                        className={`group relative flex flex-col justify-between rounded-xl border p-3.5 transition shadow-2xs ${
                          date === ovr.date
                            ? "border-[#1b2e4b] bg-blue-50/40 ring-1 ring-[#1b2e4b]"
                            : isHeld
                              ? "border-amber-200 bg-amber-50/30 hover:bg-amber-50/60"
                              : "border-slate-200 bg-slate-50/60 hover:bg-slate-50"
                        }`}
                      >
                        <div>
                          {/* Date and Badges */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                              <Calendar className="h-3.5 w-3.5 text-[#1b2e4b]" />
                              <span>{formatDateLabel(ovr.date)}</span>
                              <span className="text-[11px] font-normal text-slate-400">({ovr.date})</span>
                            </div>

                            <div className="flex items-center gap-1">
                              {isHeld ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                                  <ShieldAlert className="h-3 w-3" />
                                  Blocked
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Available
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Rule pills */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {hasCustomPricing && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-800 border border-blue-200">
                                <IndianRupee className="h-3 w-3" />
                                ₹{ovr.price}/night
                              </span>
                            )}
                            {hasCustomStay && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 font-semibold text-purple-800 border border-purple-200">
                                <Moon className="h-3 w-3" />
                                {ovr.minimumStay} min nights
                              </span>
                            )}
                            {!hasCustomPricing && !hasCustomStay && !isHeld && (
                              <span className="text-slate-400">Standard rates</span>
                            )}
                          </div>

                          {/* Reason or Purpose */}
                          {ovr.bookingPurpose && (
                            <p className="mt-2 text-xs text-slate-600 bg-white/80 rounded-lg p-1.5 border border-slate-200/60 italic">
                              “{ovr.bookingPurpose}”
                            </p>
                          )}
                        </div>

                        {/* Action buttons bar */}
                        <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 text-xs">
                          {/* Left: Edit button */}
                          <button
                            type="button"
                            onClick={() => selectDate(ovr.date, ovr)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1b2e4b] shadow-2xs hover:bg-slate-100 transition cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>

                          {/* Right: Operational Actions (Cancel block or Reset rate) */}
                          <div className="flex items-center gap-1.5">
                            {isHeld ? (
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleUnblock(ovr.date, ovr.unitId || undefined)}
                                title="Cancel block and make this date available for guest bookings"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 shadow-2xs hover:bg-emerald-100 hover:border-emerald-400 transition cursor-pointer disabled:opacity-50"
                              >
                                <Unlock className="h-3 w-3 text-emerald-600" />
                                <span>Unblock Date</span>
                              </button>
                            ) : null}

                            {hasCustomPricing || hasCustomStay ? (
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleResetPricing(ovr.date, ovr.unitId || undefined)}
                                title="Reset custom price and minimum stay back to property base rate"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 shadow-2xs hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3 text-slate-500" />
                                <span>Reset Rate</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleClearAllOverrides(ovr.date, ovr.unitId || undefined)}
                              title="Clear all overrides and restore default state"
                              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-transparent text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Date Inspector & Control Panel (4 cols) */}
          <div className="space-y-4 lg:col-span-4">
            <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#1b2e4b]" />
                  <h3 className="text-sm font-bold text-slate-900">Date Inspector</h3>
                </div>
                {date && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#1b2e4b]">
                    {date}
                  </span>
                )}
              </div>

              {!date ? (
                <div className="py-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <Calendar className="h-6 w-6" />
                  </div>
                  <h4 className="mt-3 text-sm font-bold text-slate-800">No Date Selected</h4>
                  <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">
                    Click any upcoming day on the monthly calendar to block dates, adjust nightly rates, or
                    set minimum stays.
                  </p>
                </div>
              ) : date < todayStr ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <Clock className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
                      <div>
                        <p className="font-bold text-slate-800">Past Date (Locked)</p>
                        <p className="mt-1 leading-relaxed">
                          Dates prior to today ({todayStr}) cannot be modified, blocked, or unblocked.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : selected?.status === "booked" ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                    <div className="flex items-start gap-2">
                      <Lock className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                      <div>
                        <p className="font-bold">Reserved by Confirmed Guest</p>
                        <p className="mt-1 leading-relaxed">
                          This date has an active confirmed booking and cannot be modified or
                          blocked.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-500">Date:</span>
                      <span className="font-bold text-slate-900">{formatDateLabel(date)} ({date})</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-500">Status:</span>
                      <span className="font-bold text-rose-700">Confirmed Booking</span>
                    </div>
                    {selected.bookingDetailsName && (
                      <div className="flex justify-between border-b border-slate-100 py-1.5">
                        <span className="text-slate-500">Guest Name:</span>
                        <span className="font-semibold text-slate-900">{selected.bookingDetailsName}</span>
                      </div>
                    )}
                    {(selected as any).booking?.bookingReference && (
                      <div className="flex justify-between border-b border-slate-100 py-1.5">
                        <span className="text-slate-500">Booking Ref:</span>
                        <span className="font-mono font-bold text-[#1b2e4b]">{(selected as any).booking.bookingReference}</span>
                      </div>
                    )}
                    {(selected as any).booking?.checkIn && (selected as any).booking?.checkOut && (
                      <div className="flex justify-between border-b border-slate-100 py-1.5">
                        <span className="text-slate-500">Stay Duration:</span>
                        <span className="font-semibold text-slate-800">
                          {formatDateLabel((selected as any).booking.checkIn)} → {formatDateLabel((selected as any).booking.checkOut)}
                        </span>
                      </div>
                    )}
                    {!isSupervisor && (selected as any).booking?.totalAmount && (
                      <div className="flex justify-between border-b border-slate-100 py-1.5">
                        <span className="text-slate-500">Booking Value:</span>
                        <span className="font-bold text-slate-900">₹{Number((selected as any).booking.totalAmount).toLocaleString("en-IN")}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2">
                    <Link
                      to="/host/bookings"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64]"
                    >
                      <span>View in Bookings Page</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : isSupervisor ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 shrink-0 text-[#1b2e4b] mt-0.5" />
                      <div>
                        <p className="font-bold text-slate-900">Supervisor Operations View</p>
                        <p className="mt-1 leading-relaxed text-slate-600">
                          You have operational view access to this property's calendar. Custom rate modifications and manual date blocks are reserved for property owners.
                        </p>
                        <div className="mt-3">
                          <Link
                            to="/host/bookings"
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#1b2e4b] hover:underline"
                          >
                            <span>Go to Bookings to request a reservation</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-500">Date:</span>
                      <span className="font-bold text-slate-900">{formatDateLabel(date)} ({date})</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-500">Availability:</span>
                      <span className={`font-bold ${selected?.status === "held" ? "text-amber-700" : "text-emerald-700"}`}>
                        {selected?.status === "held" ? "Blocked from Guests" : "Available to Book"}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {/* Status Banner */}
                  <div
                    className={`rounded-xl border p-3.5 text-xs ${
                      selected?.status === "held"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : "border-emerald-200 bg-emerald-50 text-emerald-900"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      {selected?.status === "held" ? (
                        <>
                          <ShieldAlert className="h-4 w-4 text-amber-600" />
                          <span>Status: Blocked from Guests</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span>Status: Available to Book</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] opacity-90 leading-relaxed">
                      {entirePropertySelected
                        ? "Action applies across all inventory units in this property."
                        : `Action applies to: ${unitOptions.find((u) => u.id === activeUnitId)?.name ?? "Unit"}.`}
                    </p>
                  </div>

                  {/* Form Inputs */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold text-slate-700">
                          Nightly Price Override (₹)
                        </label>
                        {price && (
                          <button
                            type="button"
                            onClick={() => setPrice("")}
                            className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="relative mt-1">
                        <IndianRupee className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={price}
                          onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
                          placeholder="Leave blank for base listing rate"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold text-slate-700">
                          Minimum Nights Requirement
                        </label>
                        {minimumStay && (
                          <button
                            type="button"
                            onClick={() => setMinimumStay("")}
                            className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="relative mt-1">
                        <Moon className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={minimumStay}
                          onChange={(e) => setMinimumStay(e.target.value.replace(/[^\d]/g, ""))}
                          placeholder="e.g. 2 nights"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700">
                        Reason / Internal Note
                      </label>
                      <input
                        type="text"
                        value={bookingPurpose}
                        onChange={(e) => setBookingPurpose(e.target.value)}
                        placeholder="e.g. Deep cleaning, maintenance, family stay"
                        className="mt-1 w-full rounded-xl border border-slate-300 py-2 px-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                      />
                    </div>
                  </div>

                  {/* Operational Action Buttons */}
                  <div className="flex flex-col gap-2 pt-2">
                    {selected?.status === "held" ? (
                      <>
                        {/* 1-Click Unblock / Cancel Block CTA */}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleUnblock(date)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" />
                          )}
                          <span>Cancel Block & Open for Booking</span>
                        </button>

                        {/* Update Block Details */}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void save("held")}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 shadow-xs transition hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Pencil className="h-3.5 w-3.5" />
                          )}
                          <span>Update Block Details</span>
                        </button>

                        {(selected.price || selected.minimumStay) && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleResetPricing(date)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                            <span>Reset Rates to Property Defaults</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        {/* Save Rate & Stay CTA */}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void save("available")}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#14233a] disabled:opacity-50 cursor-pointer"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                          <span>{price || minimumStay ? "Save Rate & Stay Rules" : "Make Available"}</span>
                        </button>

                        {/* Block Date CTA */}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void save("held")}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-500 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          )}
                          <span>Block Date from Guests</span>
                        </button>

                        {/* Reset Pricing CTA */}
                        {(selected?.price || selected?.minimumStay) && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleResetPricing(date)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                            <span>Reset to Base Rate</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {iCalModalOpen && selectedProperty && (
          <ICalSyncModal
            propertyId={propertyId}
            propertyName={selectedProperty.name || "StayCo Stay"}
            unitId={activeUnitId}
            unitName={unitOptions.find((u) => u.id === activeUnitId)?.name || "Default Unit"}
            onClose={() => setICalModalOpen(false)}
            onSyncComplete={() => {
              void getAvailabilityDays(propertyId).then(setDays);
            }}
          />
        )}

        {/* Quick Unit Settings Modal (Real-Time PMS Standard) */}
        {isUnitModalOpen && (
          <Modal
            title={`Unit Settings: ${modalUnitName || activeUnitInfo?.name || "Unit"}`}
            description="Update base nightly price, capacity, and default stay rules for this unit. Calendar date overrides take precedence over base rates."
            onClose={() => {
              if (!isSavingUnit) setIsUnitModalOpen(false);
            }}
            size="md"
          >
            <div className="space-y-4 pt-1">
              {/* Unit Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700">Unit / Listing Name</label>
                <input
                  type="text"
                  value={modalUnitName}
                  onChange={(e) => setModalUnitName(e.target.value)}
                  placeholder="e.g. 1 BHK Cottage, Deluxe Villa"
                  className="mt-1 w-full rounded-xl border border-slate-300 py-2 px-3 text-xs font-semibold text-slate-900 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                />
              </div>

              {/* Base Price & Min Stay */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Standard Base Price (₹)
                  </label>
                  <div className="relative mt-1">
                    <IndianRupee className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={modalBasePrice}
                      onChange={(e) => setModalBasePrice(e.target.value.replace(/[^\d]/g, ""))}
                      placeholder="e.g. 4500"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs font-bold text-slate-900 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                    />
                  </div>
                  <span className="mt-1 block text-[10px] text-slate-400">Default rate per night</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Default Minimum Stay
                  </label>
                  <div className="relative mt-1">
                    <Moon className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={modalMinimumStay}
                      onChange={(e) => setModalMinimumStay(e.target.value.replace(/[^\d]/g, ""))}
                      placeholder="e.g. 1"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs font-bold text-slate-900 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                    />
                  </div>
                  <span className="mt-1 block text-[10px] text-slate-400">Nights minimum</span>
                </div>
              </div>

              {/* Capacity Grid */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                <h4 className="text-xs font-bold text-slate-800 mb-2.5">Unit Capacity & Room Layout</h4>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Max Guests</label>
                    <input
                      type="number"
                      min="1"
                      value={modalMaxGuests}
                      onChange={(e) => setModalMaxGuests(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Bedrooms</label>
                    <input
                      type="number"
                      min="0"
                      value={modalBedrooms}
                      onChange={(e) => setModalBedrooms(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Beds</label>
                    <input
                      type="number"
                      min="1"
                      value={modalBeds}
                      onChange={(e) => setModalBeds(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Bathrooms</label>
                    <input
                      type="number"
                      min="1"
                      value={modalBathrooms}
                      onChange={(e) => setModalBathrooms(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Deep Link to Full Listing Editor */}
              <div className="flex items-center justify-between rounded-xl bg-blue-50/60 border border-blue-100 p-3 text-xs">
                <div>
                  <p className="font-bold text-[#1b2e4b]">Need to edit photos, amenities or rules?</p>
                  <p className="text-[11px] text-slate-500">Manage all units and full listing specifications.</p>
                </div>
                <Link
                  to={`/host/properties/${propertyId}/edit`}
                  className="inline-flex items-center gap-1 font-bold text-blue-700 hover:text-blue-900 hover:underline shrink-0"
                >
                  <span>Full Editor</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSavingUnit}
                  onClick={() => setIsUnitModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingUnit}
                  onClick={() => void handleSaveUnitSettings()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#14233a] disabled:opacity-50 cursor-pointer"
                >
                  {isSavingUnit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Unit Settings</span>
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </OwnerShell>
  );
}

export default OwnerCalendarPage;
