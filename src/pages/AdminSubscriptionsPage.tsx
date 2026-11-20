import React, { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "@/layouts/AdminLayout";
import { SUBSCRIPTION_PLANS } from "@/services/subscriptionPlans";
import { getAdminTrialQueue } from "@/services/subscriptionService";
import {
  CreditCard,
  Building2,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Search,
  Filter,
  RefreshCw,
  TrendingUp,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export function AdminSubscriptionsPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getAdminTrialQueue();
      setItems(data.trials || []);
    } catch (err) {
      console.error("Failed to load admin subscriptions", err);
      toast.error("Could not fetch subscription records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  // Filtered subscriptions
  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.propertyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.ownerEmail.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;
      if (statusFilter === "all") return true;
      if (statusFilter === "trialing") return item.status === "trialing";
      if (statusFilter === "active") return item.status === "active";
      if (statusFilter === "expired") return item.status === "expired" || item.daysRemaining <= 0;
      if (statusFilter === "restricted") return item.subscriptionRestrictionActive;
      return true;
    });
  }, [items, searchQuery, statusFilter]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const total = items.length;
    const trialing = items.filter((i) => i.status === "trialing").length;
    const active = items.filter((i) => i.status === "active").length;
    const expired = items.filter((i) => i.status === "expired" || i.daysRemaining <= 0).length;
    const restricted = items.filter((i) => i.subscriptionRestrictionActive).length;

    // Calculate approximate MRR from active subscriptions
    const mrr = items.reduce((sum, i) => {
      if (i.status === "active") {
        const plan = SUBSCRIPTION_PLANS[i.planId as keyof typeof SUBSCRIPTION_PLANS] || SUBSCRIPTION_PLANS.starter;
        return sum + plan.monthlyPrice;
      }
      return sum;
    }, 0);

    return { total, trialing, active, expired, restricted, mrr, arr: mrr * 12 };
  }, [items]);

  return (
    <AdminLayout>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Host Subscriptions & Portfolio
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Monitor active host subscriptions, revenue run-rates, and commercial entitlements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/admin/trials"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition"
            >
              <Clock className="h-4 w-4" />
              <span>Trial Management Queue</span>
            </Link>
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

        {/* 4 Overview Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-400">Total Enrolled Properties</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900">{metrics.total}</span>
              <span className="text-xs text-slate-500">properties</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Under 0% StayCo commission</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-400">Active Paid Plans</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-emerald-600">{metrics.active}</span>
              <span className="text-xs text-emerald-700">active hosts</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Monthly/Annual subscribers</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-400">Trialing Properties</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-blue-600">{metrics.trialing}</span>
              <span className="text-xs text-blue-700">in 60-day trial</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Complimentary trial period</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-400">Estimated MRR Run-rate</span>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-extrabold text-slate-900">
                ₹{metrics.mrr.toLocaleString("en-IN")}
              </span>
              <span className="text-xs text-slate-400">/mo</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              ARR: ₹{metrics.arr.toLocaleString("en-IN")}/yr (excl. 18% GST)
            </p>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by property name, host, or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1b2e4b] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="trialing">Trialing</option>
              <option value="active">Active Paid</option>
              <option value="expired">Expired / Past Due</option>
              <option value="restricted">Restricted / Deactivated</option>
            </select>
          </div>
        </div>

        {/* Subscriptions Table */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          {loading ? (
            <div className="flex h-64 items-center justify-center">
              <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16">
              <Building2 className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No properties found</p>
              <p className="text-xs text-slate-400">Try adjusting your search or status filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-5">Property & Host</th>
                    <th className="py-3 px-4">Plan Tier</th>
                    <th className="py-3 px-4">Units Used</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Trial / Period End</th>
                    <th className="py-3 px-4">Listing State</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => {
                    const plan =
                      SUBSCRIPTION_PLANS[item.planId as keyof typeof SUBSCRIPTION_PLANS] ||
                      SUBSCRIPTION_PLANS.starter;

                    return (
                      <tr key={item.propertyId} className="hover:bg-slate-50/60 transition">
                        <td className="py-3.5 px-5">
                          <span className="font-bold text-slate-900">{item.propertyName}</span>
                          <div className="mt-0.5 text-slate-400">
                            {item.ownerName} ({item.ownerEmail})
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800 capitalize">
                          {plan.name} Tier
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          <strong>{item.totalUnits}</strong> / {plan.maximumUnits}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                              item.status === "active"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : item.status === "trialing"
                                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                                  : "bg-rose-50 text-rose-700 border border-rose-200"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {new Date(item.trialEnd).toLocaleDateString("en-IN")}
                          <div
                            className={`text-[10px] font-semibold ${
                              item.daysRemaining <= 7 ? "text-rose-600" : "text-slate-400"
                            }`}
                          >
                            {item.daysRemaining > 0
                              ? `${item.daysRemaining} days left`
                              : "Expired"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {item.subscriptionRestrictionActive ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" />
                              Restricted
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Live in Search
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Link
                            to={`/admin/trials?propertyId=${item.propertyId}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                          >
                            <span>Manage Trial</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminSubscriptionsPage;

