import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import { firebaseAuth } from "@/lib/firebase";
import { ApiError } from "./api-error";

const baseURL =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_MEDIA_UPLOAD_URL?.replace(/\/mediaUpload$/, "") ||
  "";

/**
 * Centralized Axios client for HTTP communication with the StayCo backend.
 * Provides automated Firebase Auth ID token injection, error normalization,
 * request timeouts, and cancellation support.
 */
export const axiosClient: AxiosInstance = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

axiosClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      if (firebaseAuth?.currentUser) {
        const token = await firebaseAuth.currentUser.getIdToken();
        if (token) {
          config.headers.set("Authorization", `Bearer ${token}`);
        }
      }
    } catch {
      // If token retrieval fails, proceed with request without Authorization header
    }
    return config;
  },
  (error) => Promise.reject(ApiError.fromUnknown(error)),
);

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const apiError = ApiError.fromUnknown(error);
    return Promise.reject(apiError);
  },
);

export default axiosClient;

