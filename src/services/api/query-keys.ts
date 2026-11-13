import type { SearchFilters } from "@/types/property";

/**
 * Centralized React Query key factories for StayCo server state.
 */
export const queryKeys = {
  properties: {
    all: ["properties"] as const,
    featured: (count: number) => ["properties", "featured", count] as const,
    detail: (slug: string) => ["properties", "detail", slug] as const,
    similar: (propertyId: string, limit: number) => ["properties", "similar", propertyId, limit] as const,
    search: (filters: SearchFilters) => ["properties", "search", filters] as const,
  },
  owner: {
    all: ["owner"] as const,
    properties: (ownerId: string) => ["owner", "properties", ownerId] as const,
    propertyDetail: (propertyId: string) => ["owner", "property", propertyId] as const,
    bookings: (ownerId: string) => ["owner", "bookings", ownerId] as const,
    earnings: (ownerId: string) => ["owner", "earnings", ownerId] as const,
    calendar: (propertyId: string, month: string) => ["owner", "calendar", propertyId, month] as const,
  },
  guest: {
    bookings: (guestId: string) => ["guest", "bookings", guestId] as const,
    bookingDetail: (bookingId: string) => ["guest", "booking", bookingId] as const,
    wishlist: (userId: string) => ["guest", "wishlist", userId] as const,
    profile: (userId: string) => ["guest", "profile", userId] as const,
  },
  admin: {
    dashboard: ["admin", "dashboard"] as const,
    properties: ["admin", "properties"] as const,
    submissions: ["admin", "submissions"] as const,
    bookings: (filters?: Record<string, unknown>) => ["admin", "bookings", filters] as const,
    payments: (filters?: Record<string, unknown>) => ["admin", "payments", filters] as const,
    refunds: ["admin", "refunds"] as const,
    payouts: ["admin", "payouts"] as const,
    reports: (period?: string, date?: string) => ["admin", "reports", period, date] as const,
    systemHealth: ["admin", "systemHealth"] as const,
    auditLogs: ["admin", "auditLogs"] as const,
  },
  taxonomy: {
    stayTypes: ["taxonomy", "stayTypes"] as const,
    serviceCities: ["taxonomy", "serviceCities"] as const,
  },
  coupons: {
    validate: (code: string, propertyId: string) => ["coupons", "validate", code, propertyId] as const,
  },
};

