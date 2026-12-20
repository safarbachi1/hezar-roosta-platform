"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpLeft,
  Briefcase,
  CheckCircle2,
  Coins,
  Download,
  Headphones,
  Loader2,
  Mail,
  Map as MapIcon,
  MapPin,
  Printer,
  ShieldCheck,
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
import {
  DashboardData,
  EffectivenessSummary,
  GeoFeatureCollection,
  GisDensityRow,
  InternalMessage,
  InvestmentOpportunity,
  NotificationItem,
} from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { TopPerformersSection } from "@/components/analytics/TopPerformersSection";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { DonutChart, HorizontalBarChart } from "@/components/ui/Charts";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[320px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs">
      در حال بارگذاری نقشه زنده...
    </div>
  ),
});

const PIPELINE_STAGES = [
  { key: "draft", label: "پیش‌نویس", color: "bg-slate-500" },
  { key: "submitted", label: "ارسال‌شده", color: "bg-sky-500" },
  { key: "under_review", label: "در دست بررسی", color: "bg-indigo-500" },
  { key: "approved", label: "مصوب", color: "bg-teal-500" },
  { key: "in_progress", label: "در حال اجرا", color: "bg-amber-500" },
  { key: "completed", label: "تکمیل‌شده", color: "bg-emerald-600" },
];

export default function DashboardPage() {
  const { user, roles, hasRole } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [effSummary, setEffSummary] = useState<EffectivenessSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<InternalMessage[]>([]);
  const [gisCollection, setGisCollection] = useState<GeoFeatureCollection | null>(null);
  const [heatmaps, setHeatmaps] = useState<{
    project_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; active_count?: number; intensity: number }>;
    ticket_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; intensity: number }>;
  }>({ project_heatmap: [], ticket_heatmap: [] });
  const [density, setDensity] = useState<GisDensityRow[]>([]);
  const [mapFlyCoords, setMapFlyCoords] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [invOpportunities, setInvOpportunities] = useState<InvestmentOpportunity[]>([]);
  const [invSummary, setInvSummary] = useState<{
    total_opportunities: number;
    published_count: number;
    pending_review_count: number;
    total_required_capital: number;
    total_raised_capital: number;
    total_inquiries: number;
    new_inquiries: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, effRes, notifRes, msgRes, gisRes, heatRes, denRes, invRes] = await Promise.all([
        apiFetch<DashboardData>("/reports/dashboard"),
        apiFetch<EffectivenessSummary>("/analytics/effectiveness-summary"),
        apiFetch<NotificationItem[]>("/notifications?per_page=6"),
        apiFetch<InternalMessage[]>("/messages?box=inbox&per_page=5"),
        apiFetch<GeoFeatureCollection>("/gis/layers"),
        apiFetch<{
          project_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; active_count?: number; intensity: number }>;
          ticket_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; intensity: number }>;
        }>("/gis/heatmaps").catch(() => ({ data: { project_heatmap: [], ticket_heatmap: [] } })),
        apiFetch<GisDensityRow[]>("/gis/analytics/density"),
        apiFetch<InvestmentOpportunity[]>("/investments").catch(() => ({ data: [] as InvestmentOpportunity[], meta: undefined })),
      ]);
      setDashboard(dashRes.data);
      setEffSummary(effRes.data);
      setNotifications(notifRes.data || []);
      setMessages(msgRes.data || []);
      setGisCollection(gisRes.data);
      setHeatmaps(heatRes.data || { project_heatmap: [], ticket_heatmap: [] });
      setDensity(denRes.data || []);
      setInvOpportunities(invRes.data || []);
      setInvSummary((invRes.meta?.summary as typeof invSummary) || null);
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
      return "نمای مدیریتی کل هلدینگ: پایش تجمیعی ۴ شرکت تابعه، تصویب طرح‌های کلان، کنترل امنیت و نشست‌ها، و ارزیابی اثربخشی.";
    }
    if (hasRole(["company_ceo", "company_pm"])) {
      return "نمای مدیریتی شرکت تابعه: راهبری پیشنهاد طرح‌ها، انتساب مجریان و نقاط عطف، و پیگیری پیشرفت فیزیکی و مالی.";
    }
    if (hasRole("supervisor")) {
      return "نمای نظارت فنی و کیفیت (QA): بازرسی گزارش‌های میدانی، ثبت مغایرت‌ها با مهلت اقدام، و کنترل انطباق.";
    }
    if (hasRole("executor")) {
      return "نمای اجرای میدانی: ثبت گزارش‌های روزانه/دوره‌ای با موقعیت GPS و مستندات و رفع مغایرت‌ها.";
    }
    if (hasRole(["provincial_rep", "village_lead"])) {
      return "میز کار راهبر و کمربسته روستا / نماینده استان: بررسی شناسنامه روستاها، ثبت نظرات محلی، ارتباط با ناظران و رصد پروژه‌های روستا.";
    }
    if (hasRole("evaluator")) {
      return "نمای ارزیابی اثربخشی و پایداری: مقایسه خط مبنا با پیامد واقعی، اشتغال‌زایی و کاهش وابستگی بیرونی.";
    }
    if (hasRole("support_agent")) {
      return "نمای مرکز ارتباطات و پشتیبانی: مدیریت تیکت‌ها، پایش SLA، پیام‌رسانی داخلی و اعلانات.";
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

  const isExecutive = hasRole(["holding_admin", "holding_exec", "company_ceo"]);

  return (
    <AppShell
      title="داشبورد مدیریتی و شاخص‌های کلیدی عملکرد"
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
      {/* Executive Role Banner + Quick Actions */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/20 bg-gradient-to-l from-emerald-50 via-[var(--bg-surface)] to-sky-50 p-4 dark:from-emerald-950/30 dark:via-[var(--bg-surface)] dark:to-sky-950/30">
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">تمرکز نقش شما در سامانه</div>
          <p className="text-xs text-[var(--text-secondary)]">{roleGuidance}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
          >
            مدیریت پرونده‌ها <ArrowUpLeft className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/gis"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 font-bold hover:bg-[var(--bg-subtle)]"
          >
            <MapIcon className="h-3.5 w-3.5 text-sky-600" />
            نقشه GIS
          </Link>
          {isExecutive && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 font-bold hover:bg-[var(--bg-subtle)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
              امنیت و دسترسی‌ها
            </Link>
          )}
        </div>
      </div>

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

      {/* Graphical Lifecycle Pipeline Funnel */}
      <Card
        title="قیف گرافیکی چرخه بررسی و اجرای پرونده‌ها"
        subtitle="پراکندگی تعداد طرح‌ها در هر مرحله از مسیر پیشنهاد تا تحویل نهایی"
        action={
          <Link href="/projects" className="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400">
            مشاهده همه پرونده‌ها
          </Link>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {PIPELINE_STAGES.map((st, idx) => {
            const count = Number(dashboard?.projects_by_status?.[st.key] || 0);
            const total = Math.max(1, Number(dashboard?.projects_count || 1));
            const pct = Math.round((count / total) * 100);
            return (
              <Link
                key={st.key}
                href="/projects"
                className="group rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5 transition hover:-translate-y-0.5 hover:border-emerald-400"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
                  <span>گام {formatFaNumber(idx + 1)}</span>
                  <span className={`h-2.5 w-2.5 rounded-full ${st.color}`} />
                </div>
                <div className="mt-1.5 text-xs font-extrabold text-[var(--text-primary)]">{st.label}</div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-xl font-black text-[var(--text-primary)]">{formatFaNumber(count)}</span>
                  <span className="text-[11px] text-[var(--text-secondary)]">{formatFaNumber(pct)}٪</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div className={`h-full rounded-full ${st.color}`} style={{ width: `${pct}%` }} />
                </div>
              </Link>
            );
          })}
        </div>
      </Card>

      {/* Live Mini GIS Map + Provincial Leaderboard (Equal Height) */}
      <div className="grid items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col lg:col-span-8">
          <Card
            className="flex h-full flex-col"
            title="نمای زنده جغرافیایی عملیات (GIS)"
            subtitle="پهنه‌های استانی، نقشه ماهواره‌ای و موقعیت طرح‌های در محدوده مجاز شما"
            action={
              <Link href="/gis" className="text-xs font-bold text-sky-700 hover:underline dark:text-sky-400">
                ورود به نقشه تمام‌صفحه
              </Link>
            }
          >
            {gisCollection ? (
              <IranMap
                features={gisCollection.features || []}
                zones={gisCollection.zones || []}
                heightClass="h-[460px]"
                flyToCoords={mapFlyCoords}
                projectHeatmap={heatmaps.project_heatmap}
                ticketHeatmap={heatmaps.ticket_heatmap}
                showZones
              />
            ) : (
              <div className="flex h-[460px] items-center justify-center text-xs text-[var(--text-secondary)]">
                در حال بارگذاری نقشه...
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col lg:col-span-4">
          <Card
            className="flex h-full flex-col"
            title="عملکرد استان‌ها و امتیاز روستاها"
            subtitle="برای تمرکز نقشه، روی هر استان کلیک کنید"
          >
            <div className="max-h-[460px] space-y-2.5 overflow-y-auto pl-1">
              {density.map((row) => (
                <button
                  key={row.province_id}
                  type="button"
                  onClick={() => {
                    if (row.center_lat && row.center_lng) {
                      setMapFlyCoords({ lat: Number(row.center_lat), lng: Number(row.center_lng), zoom: 7 });
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-right text-xs transition hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-[var(--text-primary)]">استان {row.province_name}</div>
                    <span className="shrink-0 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                      {formatFaNumber(row.projects_count)} طرح
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>{formatFaNumber(row.villages_count)} روستا</span>
                    <span>
                      امتیاز:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatFaNumber(row.avg_composite_score, 1)}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, Number(row.avg_composite_score || 0)))}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Investment Opportunities Summary Widget */}
      {invSummary && (
        <Card
          title="فرصت‌های سرمایه‌گذاری و جذب سرمایه"
          subtitle="خلاصه طرح‌های آماده مشارکت، وضعیت انتشار و درخواست‌های سرمایه‌گذاران"
          action={
            <Link href="/investments" className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400">
              مدیریت فرصت‌ها
              <ArrowUpLeft className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>فرصت‌های فعال / کل</span>
                  <Coins className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-1.5 text-xl font-black text-[var(--text-primary)] tabular-nums">
                  {formatFaNumber(invSummary.published_count)} / {formatFaNumber(invSummary.total_opportunities)}
                </div>
                {invSummary.pending_review_count > 0 && (
                  <div className="mt-0.5 text-[10px] font-bold text-amber-600">
                    {formatFaNumber(invSummary.pending_review_count)} منتظر تأیید مدیر
                  </div>
                )}
              </div>
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
                <div className="text-[11px] text-[var(--text-secondary)]">سرمایه مورد نیاز</div>
                <div className="mt-1.5 text-lg font-black text-sky-700 tabular-nums">
                  {formatFaNumber(Math.round(invSummary.total_required_capital / 1_000_000))} <span className="text-[10px]">میلیون تومان</span>
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
                <div className="text-[11px] text-[var(--text-secondary)]">سرمایه جذب‌شده</div>
                <div className="mt-1.5 text-lg font-black text-emerald-700 tabular-nums">
                  {formatFaNumber(Math.round(invSummary.total_raised_capital / 1_000_000))} <span className="text-[10px]">میلیون تومان</span>
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
                <div className="text-[11px] text-[var(--text-secondary)]">متقاضیان و سوالات</div>
                <div className="mt-1.5 text-xl font-black text-amber-600 tabular-nums">
                  {formatFaNumber(invSummary.total_inquiries)}
                </div>
                {invSummary.new_inquiries > 0 && (
                  <div className="mt-0.5 text-[10px] font-bold text-rose-600">
                    {formatFaNumber(invSummary.new_inquiries)} درخواست جدید
                  </div>
                )}
              </div>
            </div>

            {invOpportunities.length > 0 && (
              <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                {invOpportunities.slice(0, 3).map((opp) => {
                  const pct = opp.required_capital > 0 ? Math.min(100, Math.round((opp.raised_capital / opp.required_capital) * 100)) : 0;
                  return (
                    <Link
                      key={opp.id}
                      href="/investments"
                      className="flex items-center gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-2.5 text-xs transition hover:border-emerald-400"
                    >
                      <img
                        src={opp.cover_image_url || "/intro/village-real.jpg"}
                        alt={opp.title}
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-[var(--text-primary)]">{opp.title}</div>
                        <div className="mt-0.5 flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                          <span>{opp.village?.name || opp.village_name}</span>
                          <span className="font-bold text-emerald-700">{formatFaNumber(pct)}٪ جذب</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Top Performers Comparative Analytics */}
      <TopPerformersSection variant="dashboard" endpoint="/analytics/top-performers" />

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

      {/* Effectiveness + Messages + Notifications */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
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
                <div className="grid grid-cols-2 gap-3 text-xs">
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
        </div>

        <div className="lg:col-span-4">
          <Card
            title="آخرین پیام‌های داخلی"
            subtitle="ارتباط مستقیم با ناظران و کمربسته‌ها"
            action={
              <Link href="/support" className="text-xs font-bold text-indigo-600 hover:underline">
                صندوق پیام
              </Link>
            }
          >
            {messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">پیامی در صندوق دریافت موجود نیست.</p>
            ) : (
              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
                        <Mail className="h-3.5 w-3.5 text-indigo-500" />
                        {m.subject}
                      </span>
                      {m.is_broadcast && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          اطلاعیه
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">{m.body}</p>
                    <div className="mt-1.5 text-[10px] text-[var(--text-secondary)]">
                      از: {m.sender?.name} • {formatFaDate(m.created_at, true)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-3">
          <Card
            title="اعلان‌های سیستم"
            action={
              <Link href="/support" className="text-xs font-bold text-sky-700 hover:underline dark:text-sky-400">
                همه
              </Link>
            }
          >
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">اعلان جدیدی نیست.</p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-2.5 text-xs ${
                      n.status === "unread"
                        ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                        : "border-[var(--border-color)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <div className="font-bold text-[var(--text-primary)]">{n.title}</div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
