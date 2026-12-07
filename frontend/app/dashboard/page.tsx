"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Download,
  Headphones,
  Loader2,
  MapPin,
  Printer,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { apiFetch, ApiError, downloadExportCsv } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
  SECTOR_COLORS,
  SECTOR_LABELS,
  VERDICT_LABELS,
  formatFaDate,
  formatFaNumber,
  formatRial,
} from "@/lib/persian";
import { DashboardData, EffectivenessSummary, NotificationItem } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { DonutChart, HorizontalBarChart } from "@/components/ui/Charts";

export default function DashboardPage() {
  const { user, roles, hasRole } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [effSummary, setEffSummary] = useState<EffectivenessSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, effRes, notifRes] = await Promise.all([
        apiFetch<DashboardData>("/reports/dashboard"),
        apiFetch<EffectivenessSummary>("/analytics/effectiveness-summary"),
        apiFetch<NotificationItem[]>("/notifications?per_page=8"),
      ]);
      setDashboard(dashRes.data);
      setEffSummary(effRes.data);
      setNotifications(notifRes.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت داده‌های داشبورد.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadData]);

  async function handleExport(type: "projects" | "villages" | "effectiveness") {
    setExporting(type);
    try {
      await downloadExportCsv(type);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در خروجی فایل CSV.");
    } finally {
      setExporting(null);
    }
  }

  const roleGuidance = (() => {
    if (hasRole(["holding_admin", "holding_exec"])) {
      return "نمای راهبردی کل هلدینگ: پایش تجمیعی ۴ شرکت تابعه، تصویب طرح‌های بالای سقف بودجه، بررسی گزارش ممیزی تغییرناپذیر و ارزیابی اثربخشی.";
    }
    if (hasRole(["company_ceo", "company_pm"])) {
      return "نمای مدیریتی شرکت تابعه: مدیریت پیشنهاد طرح‌ها، انتساب مجریان و نقاط عطف، و پیگیری پیشرفت پروژه‌های حوزه تخصصی شرکت.";
    }
    if (hasRole("supervisor")) {
      return "نمای نظارت فنی و کیفیت (QA): بازرسی گزارش‌های میدانی، ثبت مغایرت‌ها با مهلت اقدام، و پایش انطباق پیشرفت واقعی با بودجه.";
    }
    if (hasRole("executor")) {
      return "نمای اجرای میدانی: ثبت گزارش‌های روزانه/دوره‌ای به همراه موقعیت GPS و مستندات، و پیگیری رفع مغایرت‌های محول‌شده.";
    }
    if (hasRole(["provincial_rep", "village_lead"])) {
      return "نمای استانی و راهبری محلی: پایش شناسنامه روستاهای تحت پوشش، ثبت نظرات محلی و رصد طرح‌های در حال اجرا.";
    }
    if (hasRole("evaluator")) {
      return "نمای ارزیابی اثربخشی و خوداتکایی پایدار: مقایسه خط مبنا با برونداد واقعی، اشتغال‌زایی و میزان کاهش وابستگی بیرونی.";
    }
    if (hasRole("support_agent")) {
      return "نمای مرکز پشتیبانی و SLA: مدیریت صف تیکت‌ها، پایش مهلت‌های پاسخ‌گویی (SLA) و رسیدگی به اعلانات.";
    }
    return "نمای خلاصه وضعیت عملیات در محدوده دسترسی شما.";
  })();

  const statusChartData = Object.entries(dashboard?.projects_by_status || {}).map(([status, count]) => ({
    label: PROJECT_STATUS_LABELS[status] || status,
    value: Number(count),
  }));

  const sectorChartData = Object.entries(dashboard?.projects_by_sector || {}).map(([sector, count]) => ({
    label: SECTOR_LABELS[sector] || sector,
    value: Number(count),
    color: SECTOR_COLORS[sector],
  }));

  const verdictChartData = Object.entries(effSummary?.by_verdict || {}).map(([verdict, count]) => ({
    label: VERDICT_LABELS[verdict] || verdict,
    value: Number(count),
  }));

  return (
    <AppShell
      title="داشبورد جامع و شاخص‌های کلیدی عملکرد"
      subtitle={`نقش فعال: ${roles.map((r) => ROLE_LABELS[r] || r).join(" / ")}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport("projects")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            {exporting === "projects" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            خروجی CSV پروژه‌ها
          </button>
          <button
            type="button"
            onClick={() => handleExport("villages")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-3.5 w-3.5" />
            روستاها
          </button>
          <button
            type="button"
            onClick={() => handleExport("effectiveness")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-3.5 w-3.5" />
            اثربخشی
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 dark:bg-slate-700"
          >
            <Printer className="h-3.5 w-3.5" />
            چاپ گزارش
          </button>
        </div>
      }
    >
      <AlertBox variant="info" title="تمرکز نقش شما در سامانه">
        {roleGuidance}
      </AlertBox>

      {error && <AlertBox variant="error">{error}</AlertBox>}

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="روستاهای تحت پوشش"
          value={loading ? "..." : formatFaNumber(dashboard?.villages_count)}
          hint={`${formatFaNumber(dashboard?.selected_villages_count)} روستای منتخب نهایی`}
          icon={<MapPin className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="پروژه‌های در دسترس"
          value={loading ? "..." : formatFaNumber(dashboard?.projects_count)}
          hint={`میانگین پیشرفت: ${formatFaNumber(dashboard?.avg_progress_pct, 1)}٪`}
          icon={<Briefcase className="h-5 w-5" />}
          accent="sky"
        />
        <StatCard
          label="مغایرت‌های باز"
          value={loading ? "..." : formatFaNumber(dashboard?.open_discrepancies_count)}
          hint="نیازمند پیگیری ناظر و مجری"
          icon={<AlertTriangle className="h-5 w-5" />}
          accent="amber"
        />
        <StatCard
          label="تیکت‌های باز پشتیبانی"
          value={loading ? "..." : formatFaNumber(dashboard?.open_tickets_count)}
          hint="تحت پایش SLA"
          icon={<Headphones className="h-5 w-5" />}
          accent="violet"
        />
      </div>

      {/* Financials Row (only when authorized by ABAC) */}
      {dashboard && dashboard.total_budget_rial !== undefined && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="کل بودجه مصوب (محدوده مجاز)"
            value={formatRial(dashboard.total_budget_rial)}
            icon={<Wallet className="h-5 w-5" />}
            accent="emerald"
          />
          <StatCard
            label="کل هزینه تاییدشده"
            value={formatRial(dashboard.total_spent_rial)}
            icon={<CheckCircle2 className="h-5 w-5" />}
            accent="sky"
          />
          <StatCard
            label="نرخ جذب بودجه"
            value={
              dashboard.total_budget_rial > 0
                ? `${formatFaNumber(((dashboard.total_spent_rial || 0) / dashboard.total_budget_rial) * 100, 1)}٪`
                : "۰٪"
            }
            icon={<TrendingUp className="h-5 w-5" />}
            accent="amber"
          />
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="توزیع پروژه‌ها بر اساس وضعیت چرخه عمر" subtitle="داده‌های تجمیعی در محدوده ABAC شما">
          <DonutChart
            data={statusChartData}
            centerValue={formatFaNumber(dashboard?.projects_count)}
            centerLabel="کل پروژه"
          />
        </Card>

        <Card title="پراکندگی پروژه‌ها به تفکیک حوزه تخصصی" subtitle="کشاورزی، دامپروری، شیلات و گردشگری">
          <HorizontalBarChart data={sectorChartData} unit="پروژه" />
        </Card>
      </div>

      {/* Effectiveness & Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="خلاصه اثربخشی و خوداتکایی پایدار"
          subtitle="مقایسه بروندادها، اشتغال و وابستگی بیرونی"
          action={
            <Link href="/effectiveness" className="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400">
              مشاهده جزئیات
            </Link>
          }
        >
          {effSummary ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-center">
                  <div className="text-[var(--text-secondary)]">طرح‌های ارزیابی‌شده</div>
                  <div className="mt-1 text-lg font-extrabold">{formatFaNumber(effSummary.evaluated_projects)}</div>
                </div>
                <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-center">
                  <div className="text-[var(--text-secondary)]">اشتغال ایجادشده</div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-600">
                    {formatFaNumber(effSummary.total_jobs_created)} نفر
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-center">
                  <div className="text-[var(--text-secondary)]">رشد درآمد خانوار</div>
                  <div className="mt-1 text-lg font-extrabold text-sky-600">
                    {formatFaNumber(effSummary.avg_income_growth_pct, 1)}٪
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-center">
                  <div className="text-[var(--text-secondary)]">وابستگی بیرونی</div>
                  <div className="mt-1 text-lg font-extrabold text-amber-600">
                    {formatFaNumber(effSummary.avg_external_dependency_pct, 1)}٪
                  </div>
                </div>
              </div>
              <HorizontalBarChart data={verdictChartData} unit="پروژه" />
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">در حال بارگذاری...</p>
          )}
        </Card>

        <Card
          title="آخرین اعلان‌ها و وظایف SLA"
          subtitle="رویدادهای مرتبط با ارجاع تیکت، مغایرت و بازرسی"
          action={
            <Link href="/support" className="text-xs font-bold text-sky-700 hover:underline dark:text-sky-400">
              مرکز پشتیبانی
            </Link>
          }
        >
          {notifications.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-secondary)]">اعلان جدیدی برای شما ثبت نشده است.</p>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 text-xs ${
                    n.status === "unread"
                      ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : "border-[var(--border-color)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--text-primary)]">{n.title}</span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {formatFaDate(n.created_at, true)}
                    </span>
                  </div>
                  <p className="mt-1 text-[var(--text-secondary)]">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
