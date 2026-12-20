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

const PUBLIC_SNAPSHOT_MAP: Record<string, string> = {
  "/public/overview": "/demo-snapshot/overview.json",
  "/public/portal-config": "/demo-snapshot/portal-config.json",
  "/public/registration-config": "/demo-snapshot/registration-config.json",
  "/public/map": "/demo-snapshot/map.json",
  "/public/heatmaps": "/demo-snapshot/heatmaps.json",
  "/public/geo-hierarchy": "/demo-snapshot/geo-hierarchy.json",
  "/public/villages": "/demo-snapshot/villages.json",
  "/public/projects": "/demo-snapshot/projects.json",
  "/public/investments": "/demo-snapshot/investments.json",
  "/public/top-performers": "/demo-snapshot/top-performers.json",
  // Read-only snapshot fallbacks for Demo Preview mode on Vercel
  "/analytics/top-performers": "/demo-snapshot/top-performers.json",
  "/analytics/effectiveness-summary": "/demo-snapshot/effectiveness-summary.json",
  "/reports/dashboard": "/demo-snapshot/dashboard.json",
  "/gis/layers": "/demo-snapshot/map.json",
  "/gis/heatmaps": "/demo-snapshot/heatmaps.json",
  "/gis/analytics/density": "/demo-snapshot/gis-density.json",
  "/kamarbasteh/hierarchy": "/demo-snapshot/kamarbasteh-hierarchy.json",
  "/villages/workflow/summary": "/demo-snapshot/workflow-summary.json",
  "/villages": "/demo-snapshot/villages.json",
  "/projects": "/demo-snapshot/projects.json",
  "/investments": "/demo-snapshot/investments.json",
  "/iam/organizations": "/demo-snapshot/organizations.json",
  "/iam/provinces": "/demo-snapshot/provinces.json",
  "/iam/roles": "/demo-snapshot/roles.json",
  "/messages": "/demo-snapshot/empty-list.json",
  "/notifications": "/demo-snapshot/empty-list.json",
  "/tickets": "/demo-snapshot/empty-list.json",
  "/documents": "/demo-snapshot/empty-list.json",
};

async function tryPublicSnapshotFallback<T>(path: string): Promise<{ data: T; meta?: ApiMeta } | null> {
  if (typeof window === "undefined") return null;
  const cleanPath = path.split("?")[0].replace(/\/$/, "");
  const directFile = PUBLIC_SNAPSHOT_MAP[cleanPath];
  if (directFile) {
    const res = await fetch(directFile, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as ApiSuccess<T>;
    return { data: json.data, meta: json.meta };
  }

  // Handle single-item public lookups (/public/villages/{id}, /public/projects/{id}, /public/investments/{id})
  const detailMatch = cleanPath.match(/^\/public\/(villages|projects|investments)\/(\d+)$/);
  if (detailMatch) {
    const [, kind, idStr] = detailMatch;
    const res = await fetch(`/demo-snapshot/${kind}.json`, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as ApiSuccess<Array<{ id: number }>>;
    const found = Array.isArray(json.data) ? json.data.find((x) => String(x.id) === idStr) : undefined;
    if (found) {
      return { data: found as unknown as T, meta: json.meta };
    }
  }

  return null;
}

export function isStaticDemoMode(): boolean {
  if (typeof window === "undefined") return false;
  const isLocalhostHost =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  return !isLocalhostHost && !process.env.NEXT_PUBLIC_API_URL;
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

  // In hosted environments without NEXT_PUBLIC_API_URL configured, serve exported public demo snapshot immediately
  // and cleanly disable backend-dependent actions to avoid network errors in visitor browsers.
  if (isStaticDemoMode()) {
    if (method === "GET") {
      const snap = await tryPublicSnapshotFallback<T>(path);
      if (snap) return snap;
    }
    throw new ApiError(
      "DEMO_STATIC_MODE",
      "این قابلیت نیازمند اتصال سرور Backend است و در نسخه پیش‌نمایش عمومی (Vercel) موقتاً غیرفعال شده است.",
      503
    );
  }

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
    if (method === "GET" && path.startsWith("/public/")) {
      const snap = await tryPublicSnapshotFallback<T>(path);
      if (snap) return snap;
    }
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
