"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Bot,
  Building2,
  CheckCircle2,
  Compass,
  FileSearch,
  Globe,
  Loader2,
  LogIn,
  MapPin,
  MessageSquarePlus,
  Moon,
  Search,
  Send,
  Sparkles,
  Sun,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  SECTOR_COLORS,
  SECTOR_LABELS,
  formatFaDate,
  formatFaNumber,
} from "@/lib/persian";
import {
  AiQueryResult,
  FeedbackTracking,
  GeoFeatureCollection,
  PublicOverview,
  PublicProject,
  PublicVillage,
} from "@/lib/types";
import { AlertBox, DemoBanner, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { HorizontalBarChart } from "@/components/ui/Charts";
import { Modal } from "@/components/ui/Modal";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)]">
      در حال بارگذاری نقشه تعاملی ایران...
    </div>
  ),
});

export function PublicPortalView() {
  const { user, theme, toggleTheme } = useAuth();
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [mapCollection, setMapCollection] = useState<GeoFeatureCollection | null>(null);
  const [villages, setVillages] = useState<PublicVillage[]>([]);
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Map & Directory Filters
  const [sectorFilter, setSectorFilter] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [mapShowVillages, setMapShowVillages] = useState(true);
  const [mapShowActive, setMapShowActive] = useState(true);
  const [mapShowCompleted, setMapShowCompleted] = useState(true);
  const [activeDirectoryTab, setActiveDirectoryTab] = useState<"projects" | "villages">("projects");
  const [searchQuery, setSearchQuery] = useState("");

  // Detail Modal
  const [selectedProject, setSelectedProject] = useState<PublicProject | null>(null);
  const [selectedVillage, setSelectedVillage] = useState<PublicVillage | null>(null);

  // Citizen Feedback Form
  const [fbCategory, setFbCategory] = useState<"suggestion" | "complaint" | "question" | "appreciation">("suggestion");
  const [fbVillageId, setFbVillageId] = useState("");
  const [fbProjectId, setFbProjectId] = useState("");
  const [fbMessage, setFbMessage] = useState("");
  const [fbName, setFbName] = useState("");
  const [fbContact, setFbContact] = useState("");
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbSuccess, setFbSuccess] = useState<{
    tracking_code: string;
    status: string;
    assigned_company?: string | null;
  } | null>(null);

  // Tracking Lookup
  const [trackCode, setTrackCode] = useState("HR-1405-1001");
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackResult, setTrackResult] = useState<FeedbackTracking | null>(null);

  // Public AI Q&A
  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiQueryResult | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ovRes, mapRes, vilRes, prjRes] = await Promise.all([
        apiFetch<PublicOverview>("/public/overview", { token: null }),
        apiFetch<GeoFeatureCollection>("/public/map", { token: null }),
        apiFetch<PublicVillage[]>("/public/villages?per_page=50", { token: null }),
        apiFetch<PublicProject[]>("/public/projects?per_page=50", { token: null }),
      ]);
      setOverview(ovRes.data);
      setMapCollection(mapRes.data);
      setVillages(vilRes.data || []);
      setProjects(prjRes.data || []);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "خطا در دریافت اطلاعات عمومی سامانه.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPortal();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPortal]);

  const provincesList = useMemo(() => {
    const names = new Set<string>();
    villages.forEach((v) => v.province_name && names.add(v.province_name));
    projects.forEach((p) => p.province_name && names.add(p.province_name));
    return Array.from(names);
  }, [villages, projects]);

  const filteredMapFeatures = useMemo(() => {
    if (!mapCollection?.features) return [];
    return mapCollection.features.filter((f) => {
      const p = f.properties;
      const s = p.layer === "village" ? p.primary_sector : p.sector;
      if (sectorFilter && s !== sectorFilter) return false;
      if (provinceFilter && p.province_name !== provinceFilter) return false;
      return true;
    });
  }, [mapCollection, sectorFilter, provinceFilter]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (sectorFilter && p.sector !== sectorFilter) return false;
      if (provinceFilter && p.province_name !== provinceFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          (p.village_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, sectorFilter, provinceFilter, searchQuery]);

  const filteredVillages = useMemo(() => {
    return villages.filter((v) => {
      if (sectorFilter && v.primary_sector !== sectorFilter) return false;
      if (provinceFilter && v.province_name !== provinceFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          v.name.toLowerCase().includes(q) ||
          v.code.toLowerCase().includes(q) ||
          (v.province_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [villages, sectorFilter, provinceFilter, searchQuery]);

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    setFbSubmitting(true);
    setFbError(null);
    setFbSuccess(null);
    try {
      const res = await apiFetch<{ tracking_code: string; status: string; assigned_company?: string | null }>(
        "/public/feedback",
        {
          method: "POST",
          token: null,
          body: {
            category: fbCategory,
            village_id: fbVillageId ? Number(fbVillageId) : null,
            project_id: fbProjectId ? Number(fbProjectId) : null,
            message: fbMessage,
            reporter_name: fbName || null,
            reporter_contact: fbContact || null,
          },
        }
      );
      setFbSuccess(res.data);
      setTrackCode(res.data.tracking_code);
      setFbMessage("");
    } catch (err) {
      setFbError(err instanceof ApiError ? err.message : "خطا در ثبت پیام مردمی.");
    } finally {
      setFbSubmitting(false);
    }
  }

  async function handleTrackLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setTrackLoading(true);
    setTrackError(null);
    try {
      const res = await apiFetch<FeedbackTracking>(
        `/public/feedback/${encodeURIComponent(trackCode.trim())}`,
        { token: null }
      );
      setTrackResult(res.data);
    } catch (err) {
      setTrackResult(null);
      setTrackError(err instanceof ApiError ? err.message : "کد رهگیری یافت نشد.");
    } finally {
      setTrackLoading(false);
    }
  }

  async function handlePublicAiAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<AiQueryResult>("/public/ai-ask", {
        method: "POST",
        token: null,
        body: { query: aiQuery.trim() },
      });
      setAiResult(res.data);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : "خطا در دریافت پاسخ هوشمند عمومی.");
    } finally {
      setAiLoading(false);
    }
  }

  const sectorChartData = Object.entries(overview?.sectors_summary || {}).map(([sector, count]) => ({
    label: SECTOR_LABELS[sector] || sector,
    value: Number(count),
    color: SECTOR_COLORS[sector],
  }));

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      {/* Public Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-sky-600 text-base font-black text-white shadow-md">
              هـر
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-[var(--text-primary)]">
                  درگاه شفافیت عمومی مردم — طرح هزار روستا
                </span>
                <span className="hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 sm:inline-block dark:bg-emerald-950/60 dark:text-emerald-300">
                  دسترسی آزاد عمومی
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                گزارش شفاف پروژه‌های اقتصاد مردمی، نقشه پراکندگی ایران و سامانه ثبت و پیگیری نظرات شهروندان
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              title="تغییر تم"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <Link
              href={user ? "/dashboard" : "/login"}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
            >
              <LogIn className="h-4 w-4" />
              {user ? "ورود به پنل تخصصی" : "ورود مدیران و کارشناسان"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 lg:px-6">
        <DemoBanner show={overview?.is_demo ?? true} message={overview?.demo_notice} />

        {loadError && (
          <AlertBox variant="error" title="خطا در اتصال به سرویس عمومی">
            {loadError}
          </AlertBox>
        )}

        {/* Hero Banner + KPIs */}
        <section className="rounded-3xl border border-emerald-200/70 bg-gradient-to-l from-emerald-700 via-teal-700 to-sky-800 p-6 text-white shadow-lg lg:p-8">
          <div className="grid gap-6 lg:grid-cols-3 lg:items-center">
            <div className="space-y-3 lg:col-span-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <Globe className="h-3.5 w-3.5" />
                شفافیت بدون اطلاعات محرمانه و بدون نیاز به ورود
              </div>
              <h1 className="text-2xl font-black leading-snug lg:text-3xl">
                رصد مردمی توسعه پایدار و خوداتکایی اقتصادی در روستاهای ایران
              </h1>
              <p className="max-w-2xl text-xs leading-6 text-emerald-50/90 sm:text-sm">
                در این درگاه می‌توانید پیشرفت پروژه‌های غیرمحرمانه در بخش‌های کشاورزی، دامپروری، شیلات و گردشگری را
                روی نقشه تعاملی مشاهده کنید، دیدگاه خود را ثبت نمایید و با کد رهگیری پیگیری کنید.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              <a
                href="#public-feedback"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-emerald-800 shadow-sm hover:bg-emerald-50"
              >
                <MessageSquarePlus className="h-4 w-4" />
                ثبت نظر یا شکایت مردمی
              </a>
              <a
                href="#public-ai"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Bot className="h-4 w-4" />
                پرسش از دستیار عمومی
              </a>
            </div>
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="کل روستاهای تحت پوشش"
            value={loading ? "..." : formatFaNumber(overview?.total_villages)}
            hint={`${formatFaNumber(overview?.selected_villages)} روستای منتخب نهایی`}
            icon={<MapPin className="h-5 w-5" />}
            accent="emerald"
          />
          <StatCard
            label="استان‌های فعال"
            value={loading ? "..." : formatFaNumber(overview?.provinces_covered)}
            hint="پراکندگی جغرافیایی ایران"
            icon={<Compass className="h-5 w-5" />}
            accent="sky"
          />
          <StatCard
            label="کل طرح‌های عمومی"
            value={loading ? "..." : formatFaNumber(overview?.total_public_projects)}
            hint="بدون داده‌های مالی محرمانه"
            icon={<Building2 className="h-5 w-5" />}
            accent="violet"
          />
          <StatCard
            label="پروژه‌های در حال اجرا"
            value={loading ? "..." : formatFaNumber(overview?.in_progress_projects)}
            hint="پیشرفت مستمر میدانی"
            icon={<Loader2 className="h-5 w-5" />}
            accent="amber"
          />
          <StatCard
            label="پروژه‌های تکمیل‌شده"
            value={loading ? "..." : formatFaNumber(overview?.completed_projects)}
            hint="به بهره‌برداری رسیده"
            icon={<CheckCircle2 className="h-5 w-5" />}
            accent="emerald"
          />
        </section>

        {/* Public Map + Sector Summary */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card
            className="lg:col-span-2"
            title="نقشه عمومی روستاها و پروژه‌های منتخب ایران"
            subtitle="فیلتر بر اساس استان، حوزه تخصصی و لایه نمایش — اطلاعات مالی و قراردادی در نمای عمومی منتشر نمی‌شود"
            action={
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={provinceFilter}
                  onChange={(e) => setProvinceFilter(e.target.value)}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                >
                  <option value="">همه استان‌ها</option>
                  {provincesList.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                >
                  <option value="">همه بخش‌ها</option>
                  <option value="agriculture">کشاورزی</option>
                  <option value="livestock">دامپروری</option>
                  <option value="fisheries">شیلات</option>
                  <option value="tourism">گردشگری</option>
                </select>
              </div>
            }
          >
            <div className="mb-3 flex flex-wrap gap-3 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={mapShowVillages}
                  onChange={(e) => setMapShowVillages(e.target.checked)}
                  className="accent-emerald-600"
                />
                روستاها
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={mapShowActive}
                  onChange={(e) => setMapShowActive(e.target.checked)}
                  className="accent-sky-600"
                />
                پروژه‌های فعال
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={mapShowCompleted}
                  onChange={(e) => setMapShowCompleted(e.target.checked)}
                  className="accent-emerald-600"
                />
                پروژه‌های تکمیل‌شده
              </label>
            </div>
            <IranMap
              features={filteredMapFeatures}
              showVillages={mapShowVillages}
              showActiveProjects={mapShowActive}
              showCompletedProjects={mapShowCompleted}
              heightClass="h-[420px]"
            />
          </Card>

          <div className="space-y-6">
            <Card title="پراکندگی طرح‌های عمومی به تفکیک بخش" subtitle="تعداد طرح‌های منتشرشده غیرمحرمانه">
              <HorizontalBarChart data={sectorChartData} unit="طرح" />
            </Card>

            <Card
              id="public-ai"
              title="دستیار پرسش و پاسخ عمومی"
              subtitle="محدود به اسناد و داده‌های عمومی — حفاظت‌شده در برابر استخراج داده غیرمجاز"
            >
              <form onSubmit={handlePublicAiAsk} className="space-y-3">
                <textarea
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  rows={3}
                  placeholder="سؤال خود درباره طرح‌های روستایی را بنویسید..."
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !aiQuery.trim()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  دریافت پاسخ مستند
                </button>
              </form>

              {aiError && (
                <div className="mt-3">
                  <AlertBox variant="error">{aiError}</AlertBox>
                </div>
              )}

              {aiResult && (
                <div className="mt-4 space-y-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-700 dark:text-indigo-300">پاسخ سامانه</span>
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                      اطمینان: {formatFaNumber(Math.round((aiResult.confidence || 0) * 100))}٪
                    </span>
                  </div>
                  <p className="leading-6 text-[var(--text-primary)]">{aiResult.answer}</p>
                  {aiResult.uncertainty_warning && (
                    <div className="rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      {aiResult.uncertainty_warning}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>

        {/* Public Directory (Villages & Projects) */}
        <Card
          title="فهرست عمومی روستاها و پروژه‌ها"
          subtitle="مشاهده وضعیت پیشرفت و اهداف طرح‌های غیرمحرمانه"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجوی نام، کد یا روستا..."
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-1.5 pr-8 pl-3 text-xs outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveDirectoryTab("projects")}
                  className={`rounded-lg px-3 py-1 font-semibold transition ${
                    activeDirectoryTab === "projects" ? "bg-[var(--bg-surface)] shadow-xs" : "text-[var(--text-secondary)]"
                  }`}
                >
                  طرح‌ها ({formatFaNumber(filteredProjects.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDirectoryTab("villages")}
                  className={`rounded-lg px-3 py-1 font-semibold transition ${
                    activeDirectoryTab === "villages" ? "bg-[var(--bg-surface)] shadow-xs" : "text-[var(--text-secondary)]"
                  }`}
                >
                  روستاها ({formatFaNumber(filteredVillages.length)})
                </button>
              </div>
            </div>
          }
        >
          {activeDirectoryTab === "projects" ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  onClick={() => setSelectedProject(project)}
                  className="cursor-pointer rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 transition hover:border-emerald-400 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <SectorBadge sector={project.sector} />
                    <StatusBadge status={project.status} />
                  </div>
                  <h3 className="mt-3 line-clamp-2 text-sm font-bold text-[var(--text-primary)]">{project.title}</h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {project.village_name} ({project.province_name}) • {project.company_name}
                  </p>
                  <div className="mt-4 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">پیشرفت فیزیکی</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatFaNumber(project.progress_pct, 1)}٪
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${Math.min(100, project.progress_pct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
              {filteredProjects.length === 0 && (
                <p className="col-span-full py-6 text-center text-xs text-[var(--text-secondary)]">
                  پروژه‌ای با فیلتر انتخابی یافت نشد.
                </p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2.5 px-3">کد</th>
                    <th className="py-2.5 px-3">نام روستا</th>
                    <th className="py-2.5 px-3">استان / شهرستان</th>
                    <th className="py-2.5 px-3">بخش غالب</th>
                    <th className="py-2.5 px-3">امتیاز ترکیبی</th>
                    <th className="py-2.5 px-3">وضعیت انتخاب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredVillages.map((v) => (
                    <tr
                      key={v.id}
                      onClick={() => setSelectedVillage(v)}
                      className="cursor-pointer hover:bg-[var(--bg-subtle)]/60"
                    >
                      <td className="py-2.5 px-3 font-mono text-[11px]">{v.code}</td>
                      <td className="py-2.5 px-3 font-bold">{v.name}</td>
                      <td className="py-2.5 px-3">
                        {v.province_name} {v.county_name ? `/ ${v.county_name}` : ""}
                      </td>
                      <td className="py-2.5 px-3">
                        <SectorBadge sector={v.primary_sector} />
                      </td>
                      <td className="py-2.5 px-3 font-bold text-emerald-700 dark:text-emerald-400">
                        {formatFaNumber(v.composite_score, 1)}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={v.selection_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Citizen Feedback & Tracking Code Lookup */}
        <section id="public-feedback" className="grid gap-6 lg:grid-cols-2">
          <Card
            title="ثبت دیدگاه، پیشنهاد یا شکایت مردمی"
            subtitle="پس از ثبت، یک کد رهگیری اختصاصی (HR-1405-XXXX) جهت پیگیری وضعیت دریافت خواهید کرد"
          >
            <form onSubmit={handleSubmitFeedback} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">نوع پیام</label>
                  <select
                    value={fbCategory}
                    onChange={(e) => setFbCategory(e.target.value as typeof fbCategory)}
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <option value="suggestion">پیشنهاد مردمی</option>
                    <option value="complaint">شکایت / گزارش مشکل</option>
                    <option value="question">پرسش</option>
                    <option value="appreciation">قدردانی</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">روستای مرتبط (اختیاری)</label>
                  <select
                    value={fbVillageId}
                    onChange={(e) => setFbVillageId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <option value="">انتخاب روستا...</option>
                    {villages.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.province_name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">پروژه مرتبط (اختیاری)</label>
                <select
                  value={fbProjectId}
                  onChange={(e) => setFbProjectId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <option value="">انتخاب پروژه...</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">متن پیام شهروند *</label>
                <textarea
                  required
                  minLength={5}
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  rows={3}
                  placeholder="نظر، پیشنهاد یا گزارش خود را با جزئیات بنویسید..."
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">نام (اختیاری)</label>
                  <input
                    type="text"
                    value={fbName}
                    onChange={(e) => setFbName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">شماره تماس / ایمیل (اختیاری)</label>
                  <input
                    type="text"
                    value={fbContact}
                    onChange={(e) => setFbContact(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {fbError && <AlertBox variant="error">{fbError}</AlertBox>}

              {fbSuccess && (
                <AlertBox variant="success" title="پیام شما با موفقیت ثبت شد">
                  کد رهگیری اختصاصی شما:{" "}
                  <strong className="mx-1 font-mono text-sm">{fbSuccess.tracking_code}</strong>
                  {fbSuccess.assigned_company && <span>• ارجاع خودکار به: {fbSuccess.assigned_company}</span>}
                </AlertBox>
              )}

              <button
                type="submit"
                disabled={fbSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {fbSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                ثبت پیام و دریافت کد رهگیری
              </button>
            </form>
          </Card>

          <Card
            title="پیگیری وضعیت پیام با کد رهگیری"
            subtitle="برای آزمایش می‌توانید کد نمونه HR-1405-1001 را استعلام کنید"
          >
            <form onSubmit={handleTrackLookup} className="flex gap-2">
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="مثال: HR-1405-1001"
                className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={trackLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {trackLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />}
                استعلام
              </button>
            </form>

            {trackError && (
              <div className="mt-4">
                <AlertBox variant="error">{trackError}</AlertBox>
              </div>
            )}

            {trackResult && (
              <div className="mt-4 space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-sky-700 dark:text-sky-300">
                    {trackResult.tracking_code}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                    {FEEDBACK_STATUS_LABELS[trackResult.status] || trackResult.status}
                  </span>
                </div>
                <div className="grid gap-2 text-[var(--text-secondary)] sm:grid-cols-2">
                  <div>دسته: {FEEDBACK_CATEGORY_LABELS[trackResult.category] || trackResult.category}</div>
                  <div>واحد پیگیری: {trackResult.assigned_company || "در صف بررسی"}</div>
                  {trackResult.village_name && <div>روستا: {trackResult.village_name}</div>}
                  {trackResult.created_at && <div>تاریخ ثبت: {formatFaDate(trackResult.created_at, true)}</div>}
                </div>
                {trackResult.public_response && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <div className="mb-1 font-bold">پاسخ رسمی واحد مربوطه:</div>
                    <p>{trackResult.public_response}</p>
                  </div>
                )}
              </div>
            )}
          </Card>
        </section>
      </main>

      {/* Public Project Detail Modal */}
      <Modal
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        title={selectedProject?.title || ""}
        subtitle={`${selectedProject?.code || ""} • ${selectedProject?.company_name || ""}`}
      >
        {selectedProject && (
          <div className="space-y-4 text-xs leading-6">
            <div className="flex flex-wrap gap-2">
              <SectorBadge sector={selectedProject.sector} />
              <StatusBadge status={selectedProject.status} />
            </div>
            <p className="text-sm text-[var(--text-primary)]">{selectedProject.objectives}</p>
            <div className="grid gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-2">
              <div>
                روستا: <strong>{selectedProject.village_name}</strong>
              </div>
              <div>
                استان: <strong>{selectedProject.province_name}</strong>
              </div>
              <div>
                تاریخ شروع: <strong>{formatFaDate(selectedProject.start_date)}</strong>
              </div>
              <div>
                پیشرفت فیزیکی: <strong>{formatFaNumber(selectedProject.progress_pct, 1)}٪</strong>
              </div>
            </div>
            <AlertBox variant="info">
              در راستای سیاست انتشار عمومی داده، اطلاعات مالی، قراردادها و داده‌های هویتی افراد در این درگاه نمایش داده
              نمی‌شود.
            </AlertBox>
          </div>
        )}
      </Modal>

      {/* Public Village Detail Modal */}
      <Modal
        open={Boolean(selectedVillage)}
        onClose={() => setSelectedVillage(null)}
        title={selectedVillage?.name || ""}
        subtitle={`${selectedVillage?.code || ""} • ${selectedVillage?.province_name || ""}`}
      >
        {selectedVillage && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <SectorBadge sector={selectedVillage.primary_sector} />
              <StatusBadge status={selectedVillage.selection_status} />
            </div>
            <div className="grid gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-2">
              <div>
                شهرستان: <strong>{selectedVillage.county_name || "—"}</strong>
              </div>
              <div>
                امتیاز ترکیبی ارزیابی: <strong>{formatFaNumber(selectedVillage.composite_score, 1)} از ۱۰۰</strong>
              </div>
              <div>
                مختصات جغرافیایی:{" "}
                <strong className="font-mono">
                  {selectedVillage.lat}, {selectedVillage.lng}
                </strong>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
