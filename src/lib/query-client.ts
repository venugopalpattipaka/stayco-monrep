import { QueryClient } from "@tanstack/react-query";

/**
 * Shared QueryClient instance for StayCo server state caching and deduplication.
 * Read queries have a 5-minute staleTime and 30-minute gcTime.
 * Payment and booking mutations are NEVER automatically retried.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes fresh
      gcTime: 30 * 60 * 1000, // 30 minutes in cache
      refetchOnWindowFocus: false,
      retry: (failureCount, error: any) => {
        // Do not retry 4xx client errors
        const status = error?.status;
        if (typeof status === "number" && status >= 400 && status < 500) {
          return false;
        }
        return failureCount < 2;
      },
    },
    mutations: {
      retry: 0, // Strict rule: never automatically retry mutations (especially payment/booking)
    },
  },
});

