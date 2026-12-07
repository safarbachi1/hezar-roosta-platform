"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDownLeft,
  Bot,
  Building2,
  CheckCircle2,
  Compass,
  Eye,
  FileSearch,
  Fish,
  Globe,
  Layers,
  Loader2,
  LogIn,
  MapPin,
  MessageSquarePlus,
  Moon,
  Mountain,
  Navigation,
  Search,
  Send,
  Sparkles,
  Sprout,
  Sun,
  Tractor,
  TrendingUp,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  SECTOR_COLORS,
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  formatFaDate,
  formatFaNumber,
} from "@/lib/persian";
import {
  AiQueryResult,
  FeedbackTracking,
  GeoFeature,
  GeoFeatureCollection,
  GeoZoneFeature,
  PublicOverview,
  PublicProject,
  PublicVillage,
} from "@/lib/types";
import type { MapStyleMode } from "@/components/gis/IranMap";
import { ProjectLifecycleFlow } from "@/components/projects/ProjectLifecycleFlow";
import { AlertBox, DemoBanner, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { HorizontalBarChart } from "@/components/ui/Charts";
import { Modal } from "@/components/ui/Modal";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[480px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)]">
      در حال بارگذاری نقشه تعاملی ایران...
    </div>
  ),
});

const SECTOR_META: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; gradient: string; desc: string }
> = {
  agriculture: {
    icon: Sprout,
    gradient: "from-emerald-500 to-teal-600",
    desc: "زنجیره ارزش باغی، گلخانه و آبیاری نوین",
  },
  livestock: {
    icon: Tractor,
    gradient: "from-amber-500 to-orange-600",
    desc: "دامپروری نیمه‌صنعتی و فرآوری لبنیات",
  },
  fisheries: {
    icon: Fish,
    gradient: "from-sky-500 to-blue-600",
    desc: "پرورش آبزیان، سردخانه و بسته‌بندی",
  },
  tourism: {
    icon: Mountain,
    gradient: "from-violet-500 to-purple-600",
    desc: "بوم‌گردی، صنایع‌دستی و گردشگری پایدار",
  },
};

function ProgressRing({ value, color = "#059669" }: { value: number; color?: string }) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = 20;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative flex h-13 w-13 shrink-0 items-center justify-center">
      <svg className="h-13 w-13 -rotate-90" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r={r} fill="none" stroke="currentColor" strokeWidth="4" className="text-slate-200 dark:text-slate-800" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <span className="absolute text-[11px] font-black text-[var(--text-primary)]">{formatFaNumber(clamped, 0)}٪</span>
    </div>
  );
}

export function PublicPortalView() {
  const { user, theme, toggleTheme } = useAuth();
  const mapSectionRef = useRef<HTMLDivElement | null>(null);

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
  const [mapShowZones, setMapShowZones] = useState(true);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>("osm");
  const [focusFeatureId, setFocusFeatureId] = useState<string | null>(null);
  const [activeMapFeature, setActiveMapFeature] = useState<GeoFeature | null>(null);
  const [activeMapZone, setActiveMapZone] = useState<GeoZoneFeature | null>(null);

  const [activeDirectoryTab, setActiveDirectoryTab] = useState<"projects" | "villages">("projects");
  const [searchQuery, setSearchQuery] = useState("");

  // Detail Modals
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

  const filteredMapZones = useMemo(() => {
    if (!mapCollection?.zones) return [];
    if (!provinceFilter) return mapCollection.zones;
    return mapCollection.zones.filter((z) => z.properties.province_name === provinceFilter);
  }, [mapCollection, provinceFilter]);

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

  function flyToOnMap(featureId: string) {
    setFocusFeatureId(featureId);
    const found = mapCollection?.features?.find((f) => f.id === featureId) || null;
    if (found) {
      setActiveMapZone(null);
      setActiveMapFeature(found);
    }
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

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
      {/* Top Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 text-base font-black text-white shadow-lg">
              هـر
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-[var(--text-primary)]">
                  درگاه شفافیت عمومی مردم — طرح هزار روستا
                </span>
                <span className="hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 sm:inline-block dark:bg-emerald-950/60 dark:text-emerald-300">
                  گروه اقتصاد مردمی
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                پایش زنده طرح‌های روستایی، نقشه تعاملی ایران، مسیر شفاف خوداتکایی و سامانه صدای مردم
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#public-map"
              className="hidden rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] md:inline-block"
            >
              نقشه ایران
            </a>
            <a
              href="#projects-showcase"
              className="hidden rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] md:inline-block"
            >
              طرح‌ها و روستاها
            </a>
            <a
              href="#citizen-voice"
              className="hidden rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] md:inline-block"
            >
              صدای مردم
            </a>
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
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
            >
              <LogIn className="h-4 w-4" />
              {user ? "ورود به پنل تخصصی" : "ورود مدیران و کارشناسان"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 lg:px-6">
        <DemoBanner show={overview?.is_demo ?? true} message={overview?.demo_notice} />

        {loadError && (
          <AlertBox variant="error" title="خطا در اتصال به سرویس عمومی">
            {loadError}
          </AlertBox>
        )}

        {/* Ambient Hero Section + Live Counters */}
        <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-slate-900 via-emerald-950 to-sky-950 p-6 text-white shadow-2xl sm:p-9">
          <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl" />

          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-semibold text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                رصد برخط و شفاف طرح تحول اقتصادی هزار روستا
              </div>
              <h1 className="text-2xl font-black leading-snug sm:text-3xl lg:text-4xl">
                از شناسایی ظرفیت بومی تا{" "}
                <span className="bg-gradient-to-l from-emerald-300 to-sky-300 bg-clip-text text-transparent">
                  خوداتکایی و درآمد پایدار
                </span>{" "}
                در روستاهای ایران
              </h1>
              <p className="max-w-2xl text-xs leading-7 text-slate-200/90 sm:text-sm">
                در این درگاه عمومی، شهروندان و پژوهشگران می‌توانند پراکندگی جغرافیایی روستاهای منتخب، پیشرفت فیزیکی
                طرح‌های کشاورزی، دامداری، شیلات و گردشگری را روی نقشه تعاملی مشاهده کرده و بازخورد یا درخواست خود را با
                کد رهگیری آنی ثبت کنند.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1 text-xs">
                <a
                  href="#public-map"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 font-bold text-slate-950 shadow-lg transition hover:bg-emerald-400"
                >
                  <Compass className="h-4 w-4" />
                  کاوش نقشه تعاملی ایران
                </a>
                <a
                  href="#citizen-voice"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 font-bold text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  ثبت دیدگاه و پیگیری مردمی
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              {[
                {
                  label: "روستاهای شناسنامه‌دار",
                  value: overview ? formatFaNumber(overview.total_villages) : "—",
                  sub: `${overview ? formatFaNumber(overview.selected_villages) : "—"} روستای منتخب نهایی`,
                  icon: MapPin,
                  accent: "from-emerald-500/25 to-teal-500/10 border-emerald-400/30",
                },
                {
                  label: "طرح‌های منتشرشده عمومی",
                  value: overview ? formatFaNumber(overview.total_public_projects) : "—",
                  sub: `${overview ? formatFaNumber(overview.in_progress_projects) : "—"} طرح در حال اجرا`,
                  icon: Building2,
                  accent: "from-sky-500/25 to-blue-500/10 border-sky-400/30",
                },
                {
                  label: "طرح‌های تکمیل‌شده",
                  value: overview ? formatFaNumber(overview.completed_projects) : "—",
                  sub: "دارای ارزیابی پایداری",
                  icon: CheckCircle2,
                  accent: "from-teal-500/25 to-emerald-500/10 border-teal-400/30",
                },
                {
                  label: "استان‌های تحت پوشش",
                  value: overview ? formatFaNumber(overview.provinces_covered) : "—",
                  sub: "۴ حوزه تخصصی اقتصاد مردمی",
                  icon: Globe,
                  accent: "from-amber-500/25 to-orange-500/10 border-amber-400/30",
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className={`rounded-2xl border bg-gradient-to-br p-4 backdrop-blur-sm transition hover:-translate-y-0.5 ${stat.accent}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-200">{stat.label}</span>
                      <Icon className="h-4 w-4 text-white/80" />
                    </div>
                    <div className="mt-2 text-2xl font-black text-white">{stat.value}</div>
                    <div className="mt-1 text-[11px] text-slate-300">{stat.sub}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive 4-Sector Showcase */}
        <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {(["agriculture", "livestock", "fisheries", "tourism"] as const).map((sec) => {
            const meta = SECTOR_META[sec];
            const Icon = meta.icon;
            const active = sectorFilter === sec;
            const count = overview?.sectors_summary?.[sec] ?? 0;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setSectorFilter((prev) => (prev === sec ? "" : sec))}
                className={`group rounded-2xl border p-4 text-right transition-all ${
                  active
                    ? "border-emerald-500 bg-emerald-50/70 shadow-md ring-2 ring-emerald-500/25 dark:bg-emerald-950/30"
                    : "border-[var(--border-color)] bg-[var(--bg-surface)] hover:-translate-y-0.5 hover:shadow-md"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-xs ${meta.gradient}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-bold">
                    {formatFaNumber(count)} طرح
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-extrabold text-[var(--text-primary)]">{SECTOR_LABELS[sec]}</span>
                  <ArrowDownLeft className="h-4 w-4 text-[var(--text-secondary)] transition group-hover:translate-x-[-2px]" />
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{meta.desc}</p>
              </button>
            );
          })}
        </section>

        {/* Visual 4-Step Self-Reliance Flow */}
        <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                مسیر شفاف تبدیل روستاها به کانون‌های خوداتکا
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                فرآیند ۴ مرحله‌ای از ارزیابی علمی ظرفیت روستا تا نظارت مردمی و سنجش درآمد پایدار
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              نظارت‌پذیری کامل و داده‌محور
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            {[
              { step: "۰۱", title: "شناسایی و امتیازدهی روستا", desc: "سنجش آب، خاک، زیرساخت، بازار و ظرفیت نیروی کار با نظر راهبر روستا" },
              { step: "۰۲", title: "تطبیق هوشمند طرح و تصویب", desc: "ارزیابی ریسک و تناسب طرح پیشنهادی شرکت تخصصی پیش از تخصیص منابع" },
              { step: "۰۳", title: "اجرای میدانی و پایش ناظر", desc: "ثبت گزارش‌های مستند با موقعیت مکانی و تفکیک کامل نقش مجری و ناظر" },
              { step: "۰۴", title: "ارزیابی پیامد و خوداتکایی", desc: "سنجش افزایش درآمد واقعی خانوار، اشتغال پایدار و قطع وابستگی به حمایت بیرونی" },
            ].map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 transition hover:border-emerald-400"
              >
                <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">گام {item.step}</span>
                <div className="mt-1 text-xs font-extrabold text-[var(--text-primary)]">{item.title}</div>
                <p className="mt-1.5 text-[11px] leading-6 text-[var(--text-secondary)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive GIS Map + Side Dossier Inspector */}
        <section id="public-map" ref={mapSectionRef} className="scroll-mt-20">
          <Card
            title="نقشه تعاملی و چندلایه طرح هزار روستا"
            subtitle="پهنه‌های استانی، روستاهای منتخب و طرح‌های عمومی (اطلاعات مالی و شخصی محرمانه مطابق قانون منتشر نمی‌شود)"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[11px] font-bold">
                  {([
                    ["osm", "معابر"],
                    ["topo", "توپوگرافی"],
                    ["dark", "شبانه"],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMapStyle(key)}
                      className={`px-2.5 py-1 transition ${
                        mapStyle === key ? "bg-sky-600 text-white" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Layers className="h-3.5 w-3.5" />
                  {formatFaNumber(filteredMapFeatures.length)} نقطه فعال
                </span>
              </div>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <select
                  value={provinceFilter}
                  onChange={(e) => {
                    setProvinceFilter(e.target.value);
                    setFocusFeatureId(null);
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 outline-none"
                >
                  <option value="">همه استان‌ها</option>
                  {provincesList.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={sectorFilter}
                  onChange={(e) => {
                    setSectorFilter(e.target.value);
                    setFocusFeatureId(null);
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 outline-none"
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
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowZones} onChange={(e) => setMapShowZones(e.target.checked)} className="accent-sky-600" />
                  پهنه‌های استانی
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowVillages} onChange={(e) => setMapShowVillages(e.target.checked)} className="accent-teal-600" />
                  روستاها
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowActive} onChange={(e) => setMapShowActive(e.target.checked)} className="accent-sky-600" />
                  طرح‌های در جریان
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowCompleted} onChange={(e) => setMapShowCompleted(e.target.checked)} className="accent-emerald-600" />
                  تکمیل‌شده
                </label>
                {(sectorFilter || provinceFilter || focusFeatureId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSectorFilter("");
                      setProvinceFilter("");
                      setFocusFeatureId(null);
                      setActiveMapFeature(null);
                      setActiveMapZone(null);
                    }}
                    className="rounded-xl border border-[var(--border-color)] px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    بازنشانی فیلترها
                  </button>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  {loading ? (
                    <div className="flex h-[480px] items-center justify-center rounded-2xl border border-[var(--border-color)]">
                      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                    </div>
                  ) : (
                    <IranMap
                      features={filteredMapFeatures}
                      zones={filteredMapZones}
                      heightClass="h-[480px]"
                      showVillages={mapShowVillages}
                      showActiveProjects={mapShowActive}
                      showCompletedProjects={mapShowCompleted}
                      showZones={mapShowZones}
                      mapStyle={mapStyle}
                      focusFeatureId={focusFeatureId}
                      onSelectFeature={(f) => {
                        setActiveMapZone(null);
                        setActiveMapFeature(f);
                        if (f.id) setFocusFeatureId(f.id);
                      }}
                      onSelectZone={(z) => {
                        setActiveMapFeature(null);
                        setActiveMapZone(z);
                      }}
                    />
                  )}
                </div>

                {/* Live Interactive Selected Dossier + Sector Chart */}
                <div className="flex flex-col gap-4 lg:col-span-4">
                  <div className="flex-1 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs">
                    {activeMapFeature ? (
                      <div className="animate-fade-up space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            <Navigation className="h-3.5 w-3.5" />
                            {activeMapFeature.properties.code}
                          </span>
                          {activeMapFeature.properties.layer === "project" && activeMapFeature.properties.status && (
                            <StatusBadge status={activeMapFeature.properties.status} />
                          )}
                        </div>
                        <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                          {activeMapFeature.properties.layer === "village"
                            ? `روستای ${activeMapFeature.properties.name}`
                            : activeMapFeature.properties.title}
                        </h3>
                        {activeMapFeature.properties.layer === "project" ? (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2">
                              <SectorBadge sector={activeMapFeature.properties.sector || "agriculture"} />
                              <span className="text-[var(--text-secondary)]">
                                {activeMapFeature.properties.company_name}
                              </span>
                            </div>
                            <div>
                              روستای هدف: <strong>{activeMapFeature.properties.village_name}</strong> (
                              {activeMapFeature.properties.province_name})
                            </div>
                            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-surface)] p-3">
                              <span>پیشرفت فیزیکی تاییدشده</span>
                              <ProgressRing
                                value={Number(activeMapFeature.properties.progress_pct || 0)}
                                color={SECTOR_COLORS[activeMapFeature.properties.sector || "agriculture"]}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const found = projects.find((pr) => pr.id === activeMapFeature.properties.entity_id);
                                if (found) setSelectedProject(found);
                              }}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 font-bold text-white hover:bg-sky-700"
                            >
                              <Eye className="h-4 w-4" />
                              مشاهده پرونده و مسیر مراحل پروژه
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div>استان: <strong>{activeMapFeature.properties.province_name}</strong></div>
                            <div>
                              امتیاز ارزیابی روستا:{" "}
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {formatFaNumber(activeMapFeature.properties.composite_score, 1)} از ۱۰۰
                              </strong>
                            </div>
                            <div>
                              وضعیت انتخاب:{" "}
                              <strong>
                                {SELECTION_STATUS_LABELS[activeMapFeature.properties.selection_status || ""] ||
                                  activeMapFeature.properties.selection_status}
                              </strong>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const found = villages.find((vl) => vl.id === activeMapFeature.properties.entity_id);
                                if (found) setSelectedVillage(found);
                              }}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 font-bold text-white hover:bg-teal-700"
                            >
                              <Eye className="h-4 w-4" />
                              مشاهده شناسنامه روستا
                            </button>
                          </div>
                        )}
                      </div>
                    ) : activeMapZone ? (
                      <div className="animate-fade-up space-y-2.5">
                        <div className="flex items-center gap-1.5 text-sm font-extrabold text-sky-700 dark:text-sky-300">
                          <Compass className="h-4 w-4" />
                          منطقه استان {activeMapZone.properties.province_name}
                        </div>
                        <div>روستاهای منتشرشده: <strong>{formatFaNumber(activeMapZone.properties.villages_count)}</strong></div>
                        <div>طرح‌های عمومی: <strong>{formatFaNumber(activeMapZone.properties.projects_count)}</strong></div>
                        <div>میانگین پیشرفت: <strong>{formatFaNumber(activeMapZone.properties.avg_progress_pct, 1)}٪</strong></div>
                        <button
                          type="button"
                          onClick={() => setProvinceFilter(activeMapZone.properties.province_name)}
                          className="w-full rounded-xl bg-sky-600 px-3 py-2 font-bold text-white hover:bg-sky-700"
                        >
                          تمرکز روی این استان
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 text-[var(--text-secondary)]">
                        <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                          <Sparkles className="h-4 w-4 text-emerald-600" />
                          جزئیات زنده نقطه انتخابی
                        </div>
                        <p>
                          روی هر نشانگر چشمک‌زن پروژه، روستا یا پهنه استانی روی نقشه کلیک کنید تا مشخصات و نمودار پیشرفت آن
                          بلافاصله اینجا نمایش داده شود.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4">
                    <div className="mb-3 text-xs font-bold text-[var(--text-primary)]">توزیع طرح‌های عمومی به تفکیک حوزه</div>
                    <HorizontalBarChart data={sectorChartData} unit="طرح" />
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </section>

        {/* Rich Visual Showcase: Projects & Villages Cards */}
        <section id="projects-showcase" className="scroll-mt-20">
          <Card
            title="ویترین طرح‌های اقتصادی و روستاهای منتخب"
            subtitle="روی هر کارت کلیک کنید تا مسیر کامل بررسی و اجرا را ببینید یا مکان آن را با انیمیشن روی نقشه بیابید"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجوی طرح، کد یا روستا..."
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-1.5 pr-8 pl-3 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="inline-flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setActiveDirectoryTab("projects")}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      activeDirectoryTab === "projects" ? "bg-emerald-600 text-white" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    طرح‌ها ({formatFaNumber(filteredProjects.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDirectoryTab("villages")}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      activeDirectoryTab === "villages" ? "bg-emerald-600 text-white" : "text-[var(--text-secondary)]"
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
                {filteredProjects.map((prj) => (
                  <article
                    key={prj.id}
                    className="group flex flex-col justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 transition-all hover:-translate-y-1 hover:border-emerald-400 hover:shadow-lg"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)]">{prj.code}</span>
                          <h3 className="text-sm font-extrabold leading-6 text-[var(--text-primary)]">{prj.title}</h3>
                        </div>
                        <ProgressRing value={prj.progress_pct} color={SECTOR_COLORS[prj.sector]} />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <SectorBadge sector={prj.sector} />
                        <StatusBadge status={prj.status} />
                      </div>

                      <p className="line-clamp-2 text-xs leading-6 text-[var(--text-secondary)]">{prj.objectives}</p>

                      <div className="rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                        <div>روستا: <strong className="text-[var(--text-primary)]">{prj.village_name}</strong> ({prj.province_name})</div>
                        <div>مجری تخصصی: <strong className="text-[var(--text-primary)]">{prj.company_name}</strong></div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-[var(--border-color)] pt-3 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedProject(prj)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white transition hover:bg-emerald-700"
                      >
                        <TrendingUp className="h-3.5 w-3.5" />
                        مسیر و جزئیات
                      </button>
                      <button
                        type="button"
                        onClick={() => flyToOnMap(`project-${prj.id}`)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 font-bold text-sky-700 transition hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/40"
                        title="پرواز نقشه به مکان طرح"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        روی نقشه
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredVillages.map((vil) => (
                  <article
                    key={vil.id}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 transition-all hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)]">{vil.code}</span>
                          <h3 className="text-sm font-extrabold text-[var(--text-primary)]">روستای {vil.name}</h3>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            استان {vil.province_name} • {vil.county_name || ""}
                          </div>
                        </div>
                        <ProgressRing value={vil.composite_score} color="#0f766e" />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <SectorBadge sector={vil.primary_sector} />
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                          {SELECTION_STATUS_LABELS[vil.selection_status] || vil.selection_status}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-[var(--border-color)] pt-3 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedVillage(vil)}
                        className="flex-1 rounded-xl bg-teal-600 px-3 py-2 font-bold text-white transition hover:bg-teal-700"
                      >
                        مشاهده شناسنامه
                      </button>
                      <button
                        type="button"
                        onClick={() => flyToOnMap(`village-${vil.id}`)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 font-bold text-sky-700 transition hover:bg-sky-50 dark:text-sky-300"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        روی نقشه
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Card>
        </section>

        {/* Citizen Voice: Public AI + Feedback + Tracking */}
        <section id="citizen-voice" className="grid scroll-mt-20 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <Card
              title="دستیار هوشمند عمومی طرح هزار روستا"
              subtitle="پاسخگویی بر اساس اطلاعات منتشرشده عمومی با ذکر منبع و سطح اطمینان"
            >
              <form onSubmit={handlePublicAiAsk} className="space-y-3">
                <textarea
                  rows={3}
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder="مثلاً: طرح هزار روستا در چه حوزه‌هایی فعالیت دارد و چگونه روستاها انتخاب می‌شوند؟"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                  پرسش از دستیار عمومی
                </button>
              </form>

              {aiError && (
                <div className="mt-3">
                  <AlertBox variant="error">{aiError}</AlertBox>
                </div>
              )}

              {aiResult && (
                <div className="animate-fade-up mt-4 space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs dark:border-indigo-800 dark:bg-indigo-950/30">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-800 dark:text-indigo-200">پاسخ هوشمند مستند</span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-slate-900 dark:text-indigo-300">
                      اطمینان: {formatFaNumber(Math.round((aiResult.confidence || 0) * 100))}٪
                    </span>
                  </div>
                  <p className="leading-6 text-[var(--text-primary)]">{aiResult.answer}</p>
                  {aiResult.sources?.length > 0 && (
                    <div className="border-t border-indigo-200/70 pt-2 dark:border-indigo-800/70">
                      <div className="font-bold">منابع:</div>
                      <ul className="list-disc space-y-0.5 pr-4 text-[11px] text-[var(--text-secondary)]">
                        {aiResult.sources.map((src, i) => (
                          <li key={i}>{String(src.title || src.type || "مستند عمومی")}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {aiResult.uncertainty_warning && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">{aiResult.uncertainty_warning}</p>
                  )}
                </div>
              )}
            </Card>

            <Card title="پیگیری کد رهگیری درخواست مردمی" subtitle="وضعیت رسیدگی و پاسخ رسمی شرکت مسئول را استعلام بگیرید">
              <form onSubmit={handleTrackLookup} className="flex gap-2">
                <input
                  type="text"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  dir="ltr"
                  placeholder="HR-1405-1001"
                  className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs outline-none focus:border-emerald-500"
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
                <div className="mt-3">
                  <AlertBox variant="error">{trackError}</AlertBox>
                </div>
              )}

              {trackResult && (
                <div className="animate-fade-up mt-4 space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {trackResult.tracking_code}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                      {FEEDBACK_STATUS_LABELS[trackResult.status] || trackResult.status}
                    </span>
                  </div>
                  <div>دسته‌بندی: {FEEDBACK_CATEGORY_LABELS[trackResult.category] || trackResult.category}</div>
                  {trackResult.assigned_company && <div>واحد مسئول: {trackResult.assigned_company}</div>}
                  {trackResult.village_name && <div>روستا: {trackResult.village_name}</div>}
                  {trackResult.public_response && (
                    <div className="rounded-xl bg-[var(--bg-surface)] p-3 text-[var(--text-primary)]">
                      <span className="font-bold">پاسخ رسمی: </span>
                      {trackResult.public_response}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          <div className="lg:col-span-7">
            <Card
              title="ثبت نظر، پیشنهاد یا شکایت مردمی"
              subtitle="پیام شما با هوش مصنوعی به شرکت تخصصی مربوط ارجاع داده می‌شود و کد رهگیری آنی دریافت می‌کنید"
            >
              <form onSubmit={handleSubmitFeedback} className="space-y-4">
                {fbError && <AlertBox variant="error">{fbError}</AlertBox>}
                {fbSuccess && (
                  <AlertBox variant="success" title="درخواست شما ثبت و ارجاع شد">
                    <div className="space-y-1">
                      <div>
                        کد رهگیری شما:{" "}
                        <strong className="font-mono text-sm underline">{fbSuccess.tracking_code}</strong>
                      </div>
                      {fbSuccess.assigned_company && (
                        <div>ارجاع خودکار به: {fbSuccess.assigned_company}</div>
                      )}
                    </div>
                  </AlertBox>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">نوع پیام</label>
                    <select
                      value={fbCategory}
                      onChange={(e) =>
                        setFbCategory(e.target.value as "suggestion" | "complaint" | "question" | "appreciation")
                      }
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      {Object.entries(FEEDBACK_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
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
                  <div>
                    <label className="mb-1 block text-xs font-semibold">طرح مرتبط (اختیاری)</label>
                    <select
                      value={fbProjectId}
                      onChange={(e) => setFbProjectId(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      <option value="">انتخاب طرح...</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">متن نظر، درخواست یا گزارش مردمی</label>
                  <textarea
                    required
                    minLength={5}
                    rows={4}
                    value={fbMessage}
                    onChange={(e) => setFbMessage(e.target.value)}
                    placeholder="دیدگاه یا گزارش خود را با جزئیات بنویسید..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">نام (اختیاری)</label>
                    <input
                      type="text"
                      value={fbName}
                      onChange={(e) => setFbName(e.target.value)}
                      placeholder="نام شهروند"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">شماره تماس / ایمیل (اختیاری و محرمانه)</label>
                    <input
                      type="text"
                      value={fbContact}
                      onChange={(e) => setFbContact(e.target.value)}
                      placeholder="در درگاه عمومی منتشر نمی‌شود"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={fbSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  {fbSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  ارسال و دریافت کد رهگیری
                </button>
              </form>
            </Card>
          </div>
        </section>
      </main>

      {/* Public Project Detail + Visual Flow Modal */}
      <Modal
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        title={selectedProject ? `پرونده عمومی طرح: ${selectedProject.title}` : ""}
        maxWidth="max-w-4xl"
      >
        {selectedProject && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SectorBadge sector={selectedProject.sector} />
                <StatusBadge status={selectedProject.status} />
                <span className="font-mono text-[var(--text-secondary)]">{selectedProject.code}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = selectedProject.id;
                  setSelectedProject(null);
                  flyToOnMap(`project-${id}`);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 font-bold text-white hover:bg-sky-700"
              >
                <Navigation className="h-3.5 w-3.5" />
                نمایش روی نقشه
              </button>
            </div>

            <ProjectLifecycleFlow
              status={selectedProject.status}
              progressPct={selectedProject.progress_pct}
              compact
            />

            <p className="rounded-2xl bg-[var(--bg-canvas)] p-4 leading-7 text-[var(--text-primary)]">
              {selectedProject.objectives}
            </p>

            <div className="grid gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-2">
              <div>شرکت تخصصی مجری: <strong>{selectedProject.company_name || "—"}</strong></div>
              <div>روستا و استان: <strong>{selectedProject.village_name} ({selectedProject.province_name})</strong></div>
              <div>تاریخ شروع: <strong>{formatFaDate(selectedProject.start_date)}</strong></div>
              <div>تاریخ پایان برنامه‌ریزی‌شده: <strong>{formatFaDate(selectedProject.end_date)}</strong></div>
              <div>وضعیت جاری: <strong>{PROJECT_STATUS_LABELS[selectedProject.status]}</strong></div>
              <div>پیشرفت فیزیکی تاییدشده: <strong>{formatFaNumber(selectedProject.progress_pct, 1)}٪</strong></div>
            </div>

            <AlertBox variant="info">
              اطلاعات مالی، قراردادی و هویتی افراد در درگاه عمومی منتشر نمی‌شود و صرفاً شاخص‌های پیشرفت و اهداف قابل مشاهده است.
            </AlertBox>
          </div>
        )}
      </Modal>

      {/* Public Village Detail Modal */}
      <Modal
        open={Boolean(selectedVillage)}
        onClose={() => setSelectedVillage(null)}
        title={selectedVillage ? `شناسنامه عمومی روستای ${selectedVillage.name}` : ""}
      >
        {selectedVillage && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SectorBadge sector={selectedVillage.primary_sector} />
                <span className="font-mono text-[var(--text-secondary)]">{selectedVillage.code}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = selectedVillage.id;
                  setSelectedVillage(null);
                  flyToOnMap(`village-${id}`);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 font-bold text-white hover:bg-teal-700"
              >
                <Navigation className="h-3.5 w-3.5" />
                نمایش روی نقشه
              </button>
            </div>
            <div className="grid gap-3 rounded-2xl bg-[var(--bg-canvas)] p-4 sm:grid-cols-2">
              <div>استان / شهرستان: <strong>{selectedVillage.province_name} / {selectedVillage.county_name || "—"}</strong></div>
              <div>وضعیت انتخاب: <strong>{SELECTION_STATUS_LABELS[selectedVillage.selection_status] || selectedVillage.selection_status}</strong></div>
              <div>امتیاز ترکیبی: <strong>{formatFaNumber(selectedVillage.composite_score, 1)} از ۱۰۰</strong></div>
              <div>مختصات جغرافیایی: <strong className="font-mono" dir="ltr">{selectedVillage.lat}, {selectedVillage.lng}</strong></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
