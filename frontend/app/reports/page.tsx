"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Filter, Loader2, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadReportExport } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  INSPECTION_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  SEVERITY_LABELS,
  WATER_STATUS_LABELS,
  formatFaDate,
  formatFaNumber,
  formatRial,
} from "@/lib/persian";

const REPORT_COL_LABELS: Record<string, string> = {
  id: "شناسه",
  code: "کد",
  title: "عنوان",
  name: "نام",
  display_name: "عنوان فارسی",
  username: "نام کاربری",
  email: "ایمیل",
  phone: "شماره موبایل",
  company: "شرکت مجری",
  province: "استان",
  county: "شهرستان",
  village: "روستا",
  sector: "حوزه تخصصی",
  primary_sector: "بخش غالب",
  status: "وضعیت",
  selection_status: "وضعیت انتخاب",
  inspection_status: "وضعیت بازرسی",
  progress_pct: "پیشرفت فیزیکی (٪)",
  physical_progress: "پیشرفت فیزیکی (٪)",
  classification: "سطح محرمانگی",
  budget_rial: "بودجه مصوب (ریال)",
  spent_rial: "هزینه‌کرد (ریال)",
  population: "جمعیت",
  active_workforce: "نیروی کار فعال",
  water_status: "وضعیت آب",
  composite_score: "امتیاز ترکیبی",
  type: "نوع",
  national_id: "شناسه ملی",
  description: "توضیحات",
  roles: "نقش‌ها",
  permissions_count: "تعداد مجوزها",
  is_active: "فعال",
  mfa_enabled: "احراز دومرحله‌ای",
  severity: "شدت",
  report_type: "نوع گزارش",
  created_at: "تاریخ ثبت",
  income_change_pct: "تغییر درآمد (٪)",
  jobs_created: "اشتغال ایجادشده",
  sustainability_score: "امتیاز پایداری",
};

const CLASSIFICATION_LABELS: Record<string, string> = {
  public: "عمومی",
  internal: "داخلی",
  confidential: "محرمانه",
};

function formatReportCell(col: string, val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "بله" : "خیر";
  const s = String(val);
  if (col === "sector" || col === "primary_sector") return SECTOR_LABELS[s] || s;
  if (col === "status") return PROJECT_STATUS_LABELS[s] || INSPECTION_STATUS_LABELS[s] || s;
  if (col === "inspection_status") return INSPECTION_STATUS_LABELS[s] || s;
  if (col === "selection_status") return SELECTION_STATUS_LABELS[s] || s;
  if (col === "water_status") return WATER_STATUS_LABELS[s] || s;
  if (col === "classification") return CLASSIFICATION_LABELS[s] || s;
  if (col === "severity") return SEVERITY_LABELS[s] || s;
  if (col === "type") return s === "holding" ? "هلدینگ" : s === "subsidiary" ? "شرکت تابعه" : s;
  if (col === "roles") {
    return s
      .split(",")
      .map((r) => ROLE_LABELS[r.trim()] || r.trim())
      .join("، ");
  }
  if (col === "budget_rial" || col === "spent_rial") return formatRial(Number(val));
  if (col === "created_at") return formatFaDate(s);
  if (typeof val === "number") return formatFaNumber(val, col.includes("pct") || col.includes("score") ? 1 : 0);
  return s;
}
import { Organization, Province } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { JalaliDatePicker } from "@/components/ui/JalaliDatePicker";

type ReportType =
  | "projects"
  | "villages"
  | "effectiveness"
  | "discrepancies"
  | "field_reports"
  | "organizations"
  | "users"
  | "roles";

const REPORT_TYPES: Array<{ id: ReportType; label: string; desc: string }> = [
  { id: "projects", label: "طرح‌ها و پروژه‌ها", desc: "وضعیت اجرا، پیشرفت فیزیکی و بودجه در محدوده مجاز" },
  { id: "villages", label: "روستاها و امتیازدهی", desc: "شناسنامه، جمعیت، وضعیت آب و امتیاز انتخاب" },
  { id: "effectiveness", label: "اثربخشی و خوداتکایی", desc: "تغییر درآمد، اشتغال و وابستگی بیرونی" },
  { id: "discrepancies", label: "مغایرت‌ها و اصلاحیه‌ها", desc: "موارد ثبت‌شده ناظران و وضعیت رفع" },
  { id: "field_reports", label: "گزارش‌های میدانی", desc: "گزارش‌های ارسالی مجریان و نتیجه بازرسی" },
  { id: "organizations", label: "ساختار سازمانی و شرکت‌ها", desc: "هلدینگ، شرکت‌های تابعه و وضعیت فعالیت" },
  { id: "users", label: "کاربران و کمربسته‌ها", desc: "حساب‌های کاربری، نقش‌ها و محدوده دسترسی" },
  { id: "roles", label: "نقش‌ها و مجوزهای دسترسی", desc: "ماتریس نقش‌های سامانه و تعداد مجوزها" },
];

export default function ReportsCenterPage() {
  const { user } = useAuth();
  const [reportType, setReportType] = useState<ReportType>("projects");
  const [provinceId, setProvinceId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [sector, setSector] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [provinces, setProvinces] = useState<Province[]>([]);
  const [companies, setCompanies] = useState<Organization[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    if (!user) return;
    Promise.all([apiFetch<Province[]>("/iam/provinces"), apiFetch<Organization[]>("/iam/organizations")])
      .then(([pRes, oRes]) => {
        setProvinces(pRes.data || []);
        setCompanies((oRes.data || []).filter((o) => o.type === "subsidiary"));
      })
      .catch(() => {});
  }, [user]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ type: reportType, format: "json" });
      if (provinceId) qs.set("province_id", provinceId);
      if (companyId) qs.set("company_id", companyId);
      if (sector) qs.set("sector", sector);
      if (status) qs.set("status", status);

      const res = await apiFetch<Array<Record<string, unknown>>>(`/reports/export?${qs.toString()}`);
      setRows(res.data || []);
      setPage(1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت داده‌های گزارش.");
    } finally {
      setLoading(false);
    }
  }, [reportType, provinceId, companyId, sector, status]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadPreview();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadPreview]);

  async function handleExport(format: "xlsx" | "csv") {
    setExporting(format);
    setError(null);
    try {
      await downloadReportExport(reportType, format, {
        province_id: provinceId || undefined,
        company_id: companyId || undefined,
        sector: sector || undefined,
        status: status || undefined,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تولید خروجی فایل.");
    } finally {
      setExporting(null);
    }
  }

  const columns = useMemo(() => {
    if (rows.length === 0) return [];
    return Object.keys(rows[0]);
  }, [rows]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, page]);

  return (
    <AppShell
      title="مرکز گزارش‌گیری و خروجی Excel"
      subtitle="تهیه گزارش‌های فیلترپذیر استانی، شرکتی و موضوعی با خروجی Excel، CSV و چاپ PDF در محدوده دسترسی ABAC"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport("xlsx")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {exporting === "xlsx" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            خروجی Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport("csv")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-4 w-4" />
            خروجی CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-900"
          >
            <Printer className="h-4 w-4" />
            چاپ / PDF
          </button>
        </div>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}

      {/* Report Dataset Selector */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {REPORT_TYPES.map((rt) => {
          const active = reportType === rt.id;
          return (
            <button
              key={rt.id}
              type="button"
              onClick={() => setReportType(rt.id)}
              className={`rounded-2xl border p-3.5 text-right transition ${
                active
                  ? "border-emerald-500 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-500/20 dark:bg-emerald-950/30"
                  : "border-[var(--border-color)] bg-[var(--bg-surface)] hover:border-sky-400"
              }`}
            >
              <div className="text-xs font-extrabold text-[var(--text-primary)]">{rt.label}</div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{rt.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Filters with Jalali Dates */}
      <Card
        title="فیلترهای گزارش و بازه تاریخ شمسی"
        action={
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <Filter className="h-3.5 w-3.5" />
            {formatFaNumber(rows.length)} رکورد قابل خروجی
          </span>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={provinceId}
            onChange={(e) => setProvinceId(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه استان‌ها</option>
            {provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه شرکت‌های تابعه</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه حوزه‌ها</option>
            {Object.entries(SECTOR_LABELS)
              .filter(([k]) => k !== "holding")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه وضعیت‌ها</option>
            {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <JalaliDatePicker value={dateFrom} onChange={setDateFrom} placeholder="از تاریخ شمسی" />
          <JalaliDatePicker value={dateTo} onChange={setDateTo} placeholder="تا تاریخ شمسی" />
        </div>
      </Card>

      {/* Paginated Scrollable Preview Table */}
      <Card
        title="پیش‌نمایش داده‌های گزارش"
        action={
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-[var(--border-color)] p-1.5 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span>
              صفحه {formatFaNumber(page)} از {formatFaNumber(totalPages)}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-[var(--border-color)] p-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        }
      >
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
          </div>
        ) : pagedRows.length === 0 ? (
          <p className="py-10 text-center text-xs text-[var(--text-secondary)]">
            داده‌ای مطابق فیلترهای انتخابی یافت نشد.
          </p>
        ) : (
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 border-b border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="whitespace-nowrap py-2.5 px-3 text-[11px] font-bold">
                      {REPORT_COL_LABELS[col] || col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {pagedRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[var(--bg-subtle)]/50">
                    {columns.map((col) => (
                      <td key={col} className="whitespace-nowrap py-2.5 px-3">
                        {formatReportCell(col, row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
