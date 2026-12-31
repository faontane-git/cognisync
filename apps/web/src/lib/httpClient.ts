import { clearSession, getAccessToken } from "@/lib/auth";
import type { ErrorDetail, ValidationIssue } from "@/types/api";

export class HttpError extends Error {
  status: number;
  detail: string;
  lockedUntil?: string;
  invalidFields: string[];

  constructor(
    status: number,
    detail: string,
    lockedUntil?: string,
    invalidFields: string[] = []
  ) {
    super(detail);
    this.name = "HttpError";
    this.status = status;
    this.detail = detail;
    this.lockedUntil = lockedUntil;
    this.invalidFields = invalidFields;
  }
}

const DEFAULT_API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000/api/v1";

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipAuth?: boolean;
}

/**
 * Typed HTTP client wrapper for end-to-end communication with FastAPI.
 */
// HINT (Estudiantes): Todas las páginas y componentes deben llamar al backend a través de este
// wrapper (`httpClient.get/post/patch/delete`) y nunca con `fetch` sueltos. Si en el futuro
// agregan refresh tokens o un envelope estándar `{ success, data, error }`, solo modifican este archivo.
async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuth = false, headers: customHeaders, ...rest } = options;

  const headers = new Headers(customHeaders);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  if (!isFormData && body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const token = getAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${DEFAULT_API_URL}${normalizedPath}`, {
    ...rest,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && !skipAuth && typeof window !== "undefined") {
    const current = getAccessToken();
    if (current && headers.get("Authorization") === "Bearer " + current) {
      clearSession();
      window.location.replace("/login?session=ended");
    }
  }

  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    let lockedUntil: string | undefined;
    let invalidFields: string[] | undefined;
    try {
      const errJson = (await response.json()) as {
        detail?: string | ErrorDetail | ValidationIssue[];
      };
      if (typeof errJson?.detail === "string") {
        detail = errJson.detail;
      } else if (Array.isArray(errJson?.detail)) {
        invalidFields = errJson.detail.map(({ loc }) => String(loc.at(-1)));
      } else if (errJson?.detail?.message) {
        detail = errJson.detail.message;
        lockedUntil = errJson.detail.locked_until;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new HttpError(response.status, detail, lockedUntil, invalidFields);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const httpClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "DELETE" }),
};
