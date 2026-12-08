import { ApiErrorPayload, ApiMeta, ApiSuccess } from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000/api/v1";

const TOKEN_KEY = "hr_auth_token";

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 500, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  idempotent?: boolean;
  headers?: Record<string, string>;
}

export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<{ data: T; meta?: ApiMeta }> {
  const method = options.method || "GET";
  const token = options.token !== undefined ? options.token : getStoredToken();
  const url = path.startsWith("http")
    ? path
    : `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers || {}),
  };

  let bodyPayload: BodyInit | undefined;
  if (options.body instanceof FormData) {
    bodyPayload = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyPayload = JSON.stringify(options.body);
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (options.idempotent || ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers["Idempotency-Key"] = generateIdempotencyKey();
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: bodyPayload,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "NETWORK_ERROR",
      "ارتباط با سرور برقرار نشد. لطفاً از فعال بودن سرویس Backend اطمینان حاصل کنید.",
      0
    );
  }

  const text = await response.text();
  let json: ApiSuccess<T> | ApiErrorPayload | null = null;
  try {
    json = text ? (JSON.parse(text) as ApiSuccess<T> | ApiErrorPayload) : null;
  } catch {
    throw new ApiError(
      "INVALID_RESPONSE",
      `پاسخ نامعتبر از سرور دریافت شد (کد ${response.status}).`,
      response.status
    );
  }

  if (!response.ok || !json || json.success === false) {
    const errObj = json && "error" in json ? json.error : undefined;
    throw new ApiError(
      errObj?.code || `HTTP_${response.status}`,
      errObj?.message || `خطا در ارتباط با سرور (کد ${response.status})`,
      response.status,
      errObj?.details as Record<string, unknown> | undefined
    );
  }

  return { data: json.data, meta: json.meta };
}

export async function downloadReportExport(
  type:
    | "projects"
    | "villages"
    | "effectiveness"
    | "discrepancies"
    | "field_reports"
    | "organizations"
    | "users"
    | "roles",
  format: "csv" | "xlsx" = "csv",
  filters?: { province_id?: string; company_id?: string; sector?: string; status?: string }
): Promise<void> {
  const token = getStoredToken();
  const qs = new URLSearchParams({ type, format });
  if (filters?.province_id) qs.set("province_id", filters.province_id);
  if (filters?.company_id) qs.set("company_id", filters.company_id);
  if (filters?.sector) qs.set("sector", filters.sector);
  if (filters?.status) qs.set("status", filters.status);

  const url = `${API_BASE_URL}/reports/export?${qs.toString()}`;
  const response = await fetch(url, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) {
    throw new ApiError("EXPORT_FAILED", "امکان دریافت فایل خروجی وجود ندارد.", response.status);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  const ext = format === "xlsx" ? "xls" : "csv";
  anchor.download = `hezar-roosta-${type}-${new Date().toISOString().slice(0, 10)}.${ext}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function downloadExportCsv(type: "projects" | "villages" | "effectiveness"): Promise<void> {
  return downloadReportExport(type, "csv");
}
