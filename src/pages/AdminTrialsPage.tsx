import React, { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getAdminTrialQueue,
  adminAdjustTrial,
  adminDeactivateProperty,
  adminReactivateProperty,
  adminUpdateTrialPolicy,
} from "@/services/subscriptionService";
import {
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Filter,
  Search,
  RefreshCw,
  Sliders,
  ShieldAlert,
  ArrowRight,
  X,
  History,
  Info,
} from "lucide-react";
import { toast } from "sonner";

export function AdminTrialsPage() {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [trials, setTrials] = useState<any[]>([]);
  const [policy, setPolicy] = useState<{ defaultTrialDays: number; gracePeriodDays: number }>({
    defaultTrialDays: 60,
    gracePeriodDays: 3,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "active" | "expiring_7" | "expiring_15" | "expired" | "restricted">("all");

  // Action Modals State
  const [selectedProperty, setSelectedProperty] = useState<any | null>(null);
  const [actionType, setActionType] = useState<"extend" | "reduce" | "custom_date" | "deactivate" | "reactivate" | "policy" | null>(null);
  const [adjustmentDays, setAdjustmentDays] = useState("15");
  const [customDate, setCustomDate] = useState("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load trial queue data
  const loadData = async () => {
    setLoading(true);
    try {
      const res = await getAdminTrialQueue();
      setTrials(res.trials || []);
      if (res.policy) {
        setPolicy(res.policy);
      }
    } catch (err) {
      console.error("Failed to load trial queue", err);
      toast.error("Could not fetch trial queue records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  // Pre-filter if propertyId passed in search params
  useEffect(() => {
    const propId = searchParams.get("propertyId");
    if (propId) {
      setSearchQuery(propId);
    }
  }, [searchParams]);

  // Tab Filtering
  const filteredTrials = useMemo(() => {
    return trials.filter((item) => {
      const matchesSearch =
        item.propertyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.propertyId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.ownerEmail.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (activeTab === "active") {
        return item.status === "trialing" && item.daysRemaining > 0 && !item.subscriptionRestrictionActive;
      }
      if (activeTab === "expiring_7") {
        return item.daysRemaining > 0 && item.daysRemaining <= 7 && !item.subscriptionRestrictionActive;
      }
      if (activeTab === "expiring_15") {
        return item.daysRemaining > 0 && item.daysRemaining <= 15 && !item.subscriptionRestrictionActive;
      }
      if (activeTab === "expired") {
        return item.daysRemaining <= 0 || item.status === "expired";
      }
      if (activeTab === "restricted") {
        return item.subscriptionRestrictionActive;
      }
      return true;
    });
  }, [trials, searchQuery, activeTab]);

  // Open modal helper
  const handleOpenAction = (property: any, type: "extend" | "reduce" | "custom_date" | "deactivate" | "reactivate") => {
    setSelectedProperty(property);
    setActionType(type);
    setReason("");
    setAdjustmentDays(type === "extend" ? "15" : "7");
    setCustomDate("");
  };

  // Submit trial adjustments
  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      toast.error("Please enter an audit reason of at least 3 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (actionType === "extend" || actionType === "reduce" || actionType === "custom_date") {
        const days = actionType === "custom_date" ? undefined : parseInt(adjustmentDays, 10);
        const res = await adminAdjustTrial({
          propertyId: selectedProperty.propertyId,
          action: actionType,
          days,
          customDate: actionType === "custom_date" ? customDate : undefined,
          reason: reason.trim(),
        });

        if (res.success) {
          toast.success(res.message || "Property trial updated successfully.");
          setActionType(null);
          void loadData();
        } else {
          toast.error(res.message || "Failed to update trial.");
        }
      } else if (actionType === "deactivate") {
        const res = await adminDeactivateProperty({
          propertyId: selectedProperty.propertyId,
          reason: reason.trim(),
        });

        if (res.success) {
          toast.success(res.message || "Property deactivated successfully.");
          setActionType(null);
          void loadData();
        } else {
          toast.error(res.message || "Failed to deactivate property.");
        }
      } else if (actionType === "reactivate") {
        const res = await adminReactivateProperty({
          propertyId: selectedProperty.propertyId,
          reason: reason.trim(),
          extendTrialDays: 30,
        });

        if (res.success) {
          toast.success(res.message || "Property reactivated successfully.");
          setActionType(null);
          void loadData();
        } else {
          toast.error(res.message || "Failed to reactivate property.");
        }
      }
    } catch (err: any) {
      toast.error(err.message || "Operation failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit policy update
  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await adminUpdateTrialPolicy({
        defaultTrialDays: policy.defaultTrialDays,
        gracePeriodDays: policy.gracePeriodDays,
      });

      if (res.success) {
        toast.success(res.message || "Global trial policy saved.");
        setActionType(null);
        void loadData();
      } else {
        toast.error(res.message || "Failed to save global trial policy.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to update global trial policy.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>

      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Host Trial Administration & Governance
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Audit trial timelines, apply compliant overrides, and govern automated listing deactivation.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActionType("policy")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Global Policy ({policy.defaultTrialDays}d default)</span>
            </button>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Informational Policy Banner */}
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 flex items-start gap-3 shadow-xs">
          <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Automated Deactivation & Confirmed Booking Protection Standard</p>
            <p className="text-blue-800 leading-relaxed">
              When a trial concludes without paid renewal, the property is assigned <code className="bg-blue-100 px-1 py-0.5 rounded font-mono">subscriptionRestrictionActive: true</code>. This immediately suppresses the property from public search results and rejects new booking requests. <strong>Confirmed guest reservations always remain intact and viewable</strong> so hosts can fulfill existing commitments.
            </p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "all", label: "All Properties" },
            { id: "active", label: "Active Trials" },
            { id: "expiring_7", label: "Expiring <= 7 Days" },
            { id: "expiring_15", label: "Expiring <= 15 Days" },
            { id: "expired", label: "Expired" },
            { id: "restricted", label: "Restricted / Deactivated" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${activeTab === tab.id
                ? "bg-[#1b2e4b] text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Bar */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by property, ID, host, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:outline-none bg-white shadow-2xs"
          />
        </div>

        {/* Trial Queue Table */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          {loading ? (
            <div className="flex h-64 items-center justify-center">
              <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : filteredTrials.length === 0 ? (
            <div className="text-center py-16">
              <Clock className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No properties in this view</p>
              <p className="text-xs text-slate-400">All properties meet current filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-5">Property Name & Host</th>
                    <th className="py-3 px-4">Trial Start</th>
                    <th className="py-3 px-4">Trial Expiry</th>
                    <th className="py-3 px-4">Days Left</th>
                    <th className="py-3 px-4">Search Visibility</th>
                    <th className="py-3 px-4 text-right">Trial Overrides</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrials.map((item) => (
                    <tr key={item.propertyId} className="hover:bg-slate-50/60 transition">
                      <td className="py-3.5 px-5">
                        <span className="font-bold text-slate-900">{item.propertyName}</span>
                        <div className="mt-0.5 text-slate-400">
                          {item.ownerName} ({item.ownerEmail}) · <span className="font-mono">{item.propertyId.slice(0, 8)}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {new Date(item.trialStart).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800">
                        {new Date(item.trialEnd).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${item.daysRemaining > 15
                            ? "bg-emerald-50 text-emerald-700"
                            : item.daysRemaining > 7
                              ? "bg-blue-50 text-blue-700"
                              : item.daysRemaining > 0
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                        >
                          {item.daysRemaining > 0 ? `${item.daysRemaining} days left` : "Expired"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {item.subscriptionRestrictionActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                            <AlertTriangle className="h-3 w-3" />
                            Deactivated (Hidden)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Active (Searchable)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenAction(item, "extend")}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="Extend trial by N days"
                          >
                            + Extend
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAction(item, "reduce")}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-50 cursor-pointer"
                            title="Reduce trial duration"
                          >
                            - Reduce
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAction(item, "custom_date")}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            title="Set custom expiry date"
                          >
                            Date
                          </button>
                          {item.subscriptionRestrictionActive ? (
                            <button
                              type="button"
                              onClick={() => handleOpenAction(item, "reactivate")}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              title="Reactivate property listing"
                            >
                              Reactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenAction(item, "deactivate")}
                              className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                              title="Immediately deactivate listing"
                            >
                              Deactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Trial Adjustment Modal */}
      {actionType && actionType !== "policy" && selectedProperty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setActionType(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 capitalize">
              {actionType.replace("_", " ")} Trial for {selectedProperty.propertyName}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current Expiry:{" "}
              <strong>{new Date(selectedProperty.trialEnd).toLocaleDateString("en-IN")}</strong> (
              {selectedProperty.daysRemaining} days remaining)
            </p>

            <form onSubmit={handleSubmitAction} className="mt-5 space-y-4">
              {/* Duration or Date input */}
              {(actionType === "extend" || actionType === "reduce") && (
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Number of Days to {actionType === "extend" ? "Add" : "Subtract"}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={adjustmentDays}
                    onChange={(e) => setAdjustmentDays(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1b2e4b] focus:outline-none"
                  />
                </div>
              )}

              {actionType === "custom_date" && (
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Target Expiration Date
                  </label>
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1b2e4b] focus:outline-none"
                  />
                </div>
              )}

              {actionType === "deactivate" && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                    Immediate Listing Deactivation
                  </p>
                  <p>
                    This will immediately hide the property from search and reject new bookings. Confirmed bookings will remain safe and serviceable.
                  </p>
                </div>
              )}

              {actionType === "reactivate" && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Reactivate Property Listing
                  </p>
                  <p>
                    This will restore public search visibility and grant an extension of 30 trial days so the host can complete onboarding or plan setup.
                  </p>
                </div>
              )}

              {/* Mandatory Reason */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Mandatory Audit Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain the business justification for this trial adjustment (e.g. VIP onboarding delay, seasonal extension, owner request)..."
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#1b2e4b] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  All adjustments are permanently logged in the compliance audit trail.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActionType(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`rounded-xl px-5 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 ${actionType === "deactivate"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-[#1b2e4b] hover:bg-slate-800"
                    }`}
                >
                  {isSubmitting ? "Applying..." : "Confirm & Save Override"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Trial Policy Modal */}
      {actionType === "policy" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setActionType(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">Global Trial Duration Policy</h3>
            <p className="mt-1 text-xs text-slate-500">
              Configure platform-wide trial defaults applied to newly registered properties.
            </p>

            <form onSubmit={handleSavePolicy} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Default Trial Duration (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={policy.defaultTrialDays}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      defaultTrialDays: parseInt(e.target.value, 10) || 60,
                    }))
                  }
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1b2e4b] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Standard policy is 60 days. Permitted range: 1 to 365 days.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Grace Period (Days After Expiration)
                </label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={policy.gracePeriodDays}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      gracePeriodDays: parseInt(e.target.value, 10) || 3,
                    }))
                  }
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1b2e4b] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Buffer days before search suppression takes effect.
                </p>
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActionType(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isSubmitting ? "Saving Policy..." : "Update Global Policy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </>
  );
}

export default AdminTrialsPage;

