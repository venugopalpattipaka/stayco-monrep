export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status = 500, code = "UNKNOWN_ERROR", details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  static fromUnknown(error: unknown): ApiError {
    if (error instanceof ApiError) return error;

    if (error && typeof error === "object" && "isAxiosError" in error) {
      const axiosErr = error as {
        response?: { status?: number; data?: { message?: string; code?: string; error?: string } };
        message?: string;
        code?: string;
      };
      const status = axiosErr.response?.status ?? 500;
      const message =
        axiosErr.response?.data?.message ||
        axiosErr.response?.data?.error ||
        axiosErr.message ||
        "An unexpected network error occurred.";
      const code = axiosErr.response?.data?.code || axiosErr.code || "NETWORK_ERROR";
      return new ApiError(message, status, code, axiosErr.response?.data);
    }

    if (error instanceof Error) {
      return new ApiError(error.message, 500, "INTERNAL_ERROR");
    }

    return new ApiError(String(error || "An unknown error occurred."), 500, "UNKNOWN_ERROR");
  }
}

