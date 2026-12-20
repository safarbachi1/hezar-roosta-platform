"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight,
  Layers,
  MapPin,
  Pause,
  Play,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatFaNumber, SECTOR_LABELS } from "@/lib/persian";
import { DashboardData, GeoFeatureCollection, GisDensityRow, Project } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { TopPerformersSection } from "@/components/analytics/TopPerformersSection";
import { SectorBadge } from "@/components/ui/Badge";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => <div className="flex h-[540px] items-center justify-center text-xs text-slate-300">در حال بارگذاری نقشه...</div>,
});

const SLIDES = [
  { id: 0, title: "سلسله‌مراتب تعاملی هلدینگ" },
  { id: 1, title: "نقشه بزرگ و لایه حرارتی ایران" },
  { id: 2, title: "طرح‌های پیشرو و با رشد بالا" },
  { id: 3, title: "آمار کلان پیشرفت" },
];

export default function ExecutiveReportPage() {
  const { user } = useAuth();
  const [slide, setSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<string | null>("holding");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [density, setDensity] = useState<GisDensityRow[]>([]);
  const [gisCollection, setGisCollection] = useState<GeoFeatureCollection | null>(null);
  const [heatmaps, setHeatmaps] = useState<{
    project_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; active_count?: number; intensity: number }>;
    ticket_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; intensity: number }>;
  }>({ project_heatmap: [], ticket_heatmap: [] });

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<DashboardData>("/reports/dashboard"),
      apiFetch<Project[]>("/projects?per_page=12"),
      apiFetch<GisDensityRow[]>("/gis/analytics/density"),
      apiFetch<GeoFeatureCollection>("/gis/layers"),
      apiFetch<{
        project_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; active_count?: number; intensity: number }>;
        ticket_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; intensity: number }>;
      }>("/gis/heatmaps").catch(() => ({ data: { project_heatmap: [], ticket_heatmap: [] } })),
    ])
      .then(([dRes, pRes, denRes, gRes, hRes]) => {
        setDashboard(dRes.data);
        setProjects((pRes.data || []).sort((a, b) => (b.progress_pct || 0) - (a.progress_pct || 0)));
        setDensity(denRes.data || []);
        setGisCollection(gRes.data);
        setHeatmaps(hRes.data || { project_heatmap: [], ticket_heatmap: [] });
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setSlide((s) => (s + 1) % SLIDES.length);
    }, 7500);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  const topProjects = projects.slice(0, 6);

  const renderHoverDetail = () => {
    if (hoveredNode === "kamarbasteh") {
      return (
        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-purple-200">تفکیک استانی کمربسته‌ها و روستاهای تحت پوشش</span>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-purple-500/30 px-2 py-0.5 text-[10px] font-bold">
                {formatFaNumber(density.length)} استان فعال
              </span>
              <Link href="/kamarbasteh" className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-300">
                مدیریت کمربسته‌ها ←
              </Link>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {density.map((d) => (
              <div key={d.province_id} className="rounded-xl border border-white/15 bg-white/10 p-2.5">
                <div className="font-bold text-white">استان {d.province_name}</div>
                <div className="mt-0.5 text-[11px] text-purple-200">
                  {formatFaNumber(d.villages_count)} روستا / کمربسته فعال
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
    if (hoveredNode === "provinces") {
      return (
        <div className="space-y-2 text-xs">
          <div className="font-black text-sky-200">وضعیت نمایندگان استانی و تعداد طرح در هر استان</div>
          <div className="grid gap-2 sm:grid-cols-3">
            {density.map((d) => (
              <div key={d.province_id} className="rounded-xl border border-white/15 bg-white/10 p-2.5">
                <div className="font-bold">{d.province_name}</div>
                <div className="text-[11px] text-sky-200">
                  {formatFaNumber(d.projects_count)} طرح • امتیاز {formatFaNumber(d.avg_composite_score, 1)}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
    if (hoveredNode === "ops") {
      return (
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          {[
            ["در حال اجرا", dashboard?.projects_by_status?.in_progress ?? 0, "text-amber-300"],
            ["تکمیل‌شده", dashboard?.projects_by_status?.completed ?? 0, "text-emerald-300"],
            ["در دست بررسی", dashboard?.projects_by_status?.under_review ?? 0, "text-sky-300"],
            ["متوقف / بازنگری", dashboard?.projects_by_status?.paused ?? 0, "text-rose-300"],
          ].map(([lbl, val, cls]) => (
            <div key={String(lbl)} className="rounded-xl border border-white/15 bg-white/10 p-3 text-center">
              <div className={`text-xl font-black tabular-nums ${cls}`}>{formatFaNumber(Number(val))}</div>
              <div className="text-[11px] text-slate-200">{lbl}</div>
            </div>
          ))}
        </div>
      );
    }
    if (hoveredNode && ["agriculture", "livestock", "fisheries", "tourism"].includes(hoveredNode)) {
      const cnt = dashboard?.projects_by_sector?.[hoveredNode] ?? 0;
      const pct = dashboard?.projects_count ? Math.round((cnt / dashboard.projects_count) * 100) : 0;
      return (
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <div className="text-sm font-black text-emerald-200">شرکت تخصصی {SECTOR_LABELS[hoveredNode]}</div>
            <div className="text-[11px] text-slate-200">مسئول تعریف شاخص‌های ۱۰۰ امتیازی، تأیید حداقلیات و اجرای طرح‌های حوزه تخصصی</div>
          </div>
          <div className="flex gap-4">
            <div className="text-center">
              <div className="text-2xl font-black text-amber-300">{formatFaNumber(cnt)}</div>
              <div className="text-[10px]">تعداد طرح</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-black text-emerald-300">{formatFaNumber(pct)}٪</div>
              <div className="text-[10px]">سهم از کل</div>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div className="rounded-xl border border-white/15 bg-white/10 p-3 text-center">
          <div className="text-xl font-black text-amber-300 tabular-nums">{formatFaNumber(dashboard?.villages_count ?? 0)}</div>
          <div className="text-[11px] text-slate-200">روستای شناسنامه‌دار</div>
        </div>
        <div className="rounded-xl border border-white/15 bg-white/10 p-3 text-center">
          <div className="text-xl font-black text-emerald-300 tabular-nums">{formatFaNumber(dashboard?.projects_count ?? 0)}</div>
          <div className="text-[11px] text-slate-200">کل طرح‌های سامانه</div>
        </div>
        <div className="rounded-xl border border-white/15 bg-white/10 p-3 text-center">
          <div className="text-xl font-black text-sky-300 tabular-nums">{formatFaNumber(dashboard?.avg_progress_pct ?? 0, 1)}٪</div>
          <div className="text-[11px] text-slate-200">میانگین پیشرفت کل</div>
        </div>
        <div className="rounded-xl border border-white/15 bg-white/10 p-3 text-center">
          <div className="text-xl font-black text-purple-300 tabular-nums">{formatFaNumber(density.length)}</div>
          <div className="text-[11px] text-slate-200">استان فعال</div>
        </div>
      </div>
    );
  };

  return (
    <AppShell
      title="گزارش کلان"
      subtitle="نمای موشن‌گرافیک تعاملی سلسله‌مراتب سازمانی، نقشه بزرگ حرارتی، طرح‌های پیشرو و آمار کلان پیشرفت"
      actions={
        <button
          type="button"
          onClick={() => setAutoPlay((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {autoPlay ? "توقف پخش خودکار" : "پخش خودکار ارائه"}
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex flex-wrap gap-2">
            {SLIDES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setSlide(s.id);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  slide === s.id
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {formatFaNumber(s.id + 1)}. {s.title}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSlide((s) => (s - 1 + SLIDES.length) % SLIDES.length)}
              className="rounded-lg border border-[var(--border-color)] p-1.5 hover:bg-[var(--bg-subtle)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlide((s) => (s + 1) % SLIDES.length)}
              className="rounded-lg border border-[var(--border-color)] p-1.5 hover:bg-[var(--bg-subtle)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-3xl border border-emerald-200/50 bg-gradient-to-br from-[#06231d] via-[#0a362e] to-[#0f172a] p-5 text-white shadow-2xl sm:p-6">
          <style>{`
            @keyframes flowDash {
              to { stroke-dashoffset: -28; }
            }
            .flow-line {
              stroke-dasharray: 7 7;
              animation: flowDash 1.4s linear infinite;
            }
          `}</style>

          {/* SLIDE 0: Interactive Motion-Graphic Org Hierarchy with Hover Stats Panel */}
          {slide === 0 && (
            <div className="relative z-10 space-y-5 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[11px] font-bold text-amber-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    موشن‌گرافیک تعاملی (موس را روی هر بخش ببرید تا آمار زنده نمایش داده شود)
                  </span>
                  <h2 className="mt-1.5 text-xl font-black sm:text-2xl">ساختار زنده راهبری از هلدینگ تا روستا</h2>
                </div>
              </div>

              {/* Tree Level 1 */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onMouseEnter={() => setHoveredNode("holding")}
                  onClick={() => setHoveredNode("holding")}
                  className={`rounded-2xl border px-8 py-3.5 text-center transition-all duration-300 ${
                    hoveredNode === "holding"
                      ? "scale-105 border-amber-300 bg-amber-400/25 shadow-[0_0_32px_rgba(251,191,36,0.35)]"
                      : "border-white/25 bg-white/10 hover:border-amber-300"
                  }`}
                >
                  <Building2 className="mx-auto mb-1 h-6 w-6 text-amber-300" />
                  <div className="text-sm font-black">هلدینگ اقتصاد مردمی</div>
                  <div className="text-[11px] text-amber-100">راهبری کلان • {formatFaNumber(dashboard?.projects_count ?? 0)} طرح</div>
                </button>
                <svg className="h-7 w-72 overflow-visible" viewBox="0 0 300 28">
                  <line x1="150" y1="0" x2="150" y2="28" stroke="#34d399" strokeWidth="2.5" className="flow-line" />
                  <line x1="35" y1="26" x2="265" y2="26" stroke="#34d399" strokeWidth="2" className="flow-line" />
                </svg>
              </div>

              {/* Tree Level 2: 4 Companies */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {Object.entries(SECTOR_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onMouseEnter={() => setHoveredNode(key)}
                    onClick={() => setHoveredNode(key)}
                    className={`rounded-2xl border p-3.5 text-center transition-all duration-300 ${
                      hoveredNode === key
                        ? "-translate-y-1 border-emerald-300 bg-emerald-500/30 shadow-[0_0_24px_rgba(52,211,153,0.3)]"
                        : "border-white/15 bg-white/8 hover:border-emerald-300/70"
                    }`}
                  >
                    <Layers className="mx-auto mb-1 h-5 w-5 text-emerald-300" />
                    <div className="text-xs font-extrabold">{label}</div>
                    <div className="mt-0.5 text-[11px] font-bold text-amber-300">
                      {formatFaNumber(dashboard?.projects_by_sector?.[key] ?? 0)} طرح
                    </div>
                  </button>
                ))}
              </div>

              {/* Flow Line */}
              <svg className="mx-auto h-6 w-64" viewBox="0 0 260 24">
                <line x1="130" y1="0" x2="130" y2="24" stroke="#38bdf8" strokeWidth="2.5" className="flow-line" />
              </svg>

              {/* Tree Level 3: Provinces / Kamarbasteh / Operations */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onMouseEnter={() => setHoveredNode("provinces")}
                  onClick={() => setHoveredNode("provinces")}
                  className={`rounded-2xl border p-4 text-center transition-all duration-300 ${
                    hoveredNode === "provinces"
                      ? "-translate-y-1 border-sky-300 bg-sky-500/25 shadow-[0_0_24px_rgba(56,189,248,0.35)]"
                      : "border-white/15 bg-white/8 hover:border-sky-300"
                  }`}
                >
                  <MapPin className="mx-auto mb-1 h-5 w-5 text-sky-300" />
                  <div className="text-xs font-extrabold">نمایندگان استانی</div>
                  <div className="mt-0.5 text-[11px] text-sky-200">{formatFaNumber(density.length)} استان دارای آمار</div>
                </button>
                <button
                  type="button"
                  onMouseEnter={() => setHoveredNode("kamarbasteh")}
                  onClick={() => setHoveredNode("kamarbasteh")}
                  className={`rounded-2xl border p-4 text-center transition-all duration-300 ${
                    hoveredNode === "kamarbasteh"
                      ? "-translate-y-1 border-purple-300 bg-purple-500/25 shadow-[0_0_24px_rgba(192,132,252,0.35)]"
                      : "border-white/15 bg-white/8 hover:border-purple-300"
                  }`}
                >
                  <Users className="mx-auto mb-1 h-5 w-5 text-purple-300" />
                  <div className="text-xs font-extrabold">کمربسته‌ها و دانای روستا</div>
                  <div className="mt-0.5 text-[11px] text-purple-200">{formatFaNumber(dashboard?.villages_count ?? 0)} روستای تحت پوشش</div>
                </button>
                <button
                  type="button"
                  onMouseEnter={() => setHoveredNode("ops")}
                  onClick={() => setHoveredNode("ops")}
                  className={`rounded-2xl border p-4 text-center transition-all duration-300 ${
                    hoveredNode === "ops"
                      ? "-translate-y-1 border-teal-300 bg-teal-500/25 shadow-[0_0_24px_rgba(45,212,191,0.35)]"
                      : "border-white/15 bg-white/8 hover:border-teal-300"
                  }`}
                >
                  <Activity className="mx-auto mb-1 h-5 w-5 text-teal-300" />
                  <div className="text-xs font-extrabold">عملیات و پایش میدانی</div>
                  <div className="mt-0.5 text-[11px] text-teal-200">
                    {formatFaNumber(dashboard?.projects_by_status?.in_progress ?? 0)} طرح فعال
                  </div>
                </button>
              </div>

              {/* Dynamic Hover Statistics Panel */}
              <div className="rounded-2xl border border-amber-300/35 bg-slate-950/65 p-4 backdrop-blur-xl">
                {renderHoverDetail()}
              </div>
            </div>
          )}

          {/* SLIDE 1: Large Live Map + Thermal Heatmap */}
          {slide === 1 && (
            <div className="relative z-10 space-y-3 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-black">پهنه زنده و لایه حرارتی طرح‌های ایران</h2>
                  <p className="text-xs text-emerald-100">تراکم طرح‌ها و گزارش‌های مردمی با طیف قرمز (بیشترین) تا آبی (کمترین)</p>
                </div>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                  {formatFaNumber(dashboard?.projects_count ?? 0)} پروژه ثبت‌شده
                </span>
              </div>
              {gisCollection && (
                <IranMap
                  features={gisCollection.features || []}
                  zones={gisCollection.zones || []}
                  projectHeatmap={heatmaps.project_heatmap}
                  ticketHeatmap={heatmaps.ticket_heatmap}
                  heightClass="h-[540px]"
                  showZones
                />
              )}
            </div>
          )}

          {/* SLIDE 2: Active & High-Growth Projects */}
          {slide === 2 && (
            <div className="relative z-10 space-y-4 animate-fade-up">
              <h2 className="text-xl font-black">طرح‌های فعال و پیشرو با بالاترین رشد</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {topProjects.map((p, idx) => (
                  <div key={p.id} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-black text-slate-950">
                          {formatFaNumber(idx + 1)}
                        </span>
                        <span className="truncate text-xs font-extrabold">{p.title}</span>
                      </div>
                      <SectorBadge sector={p.sector} />
                    </div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-300">{p.village?.name} ({p.village?.province?.name})</span>
                      <span className="font-black text-emerald-300 tabular-nums">{formatFaNumber(p.progress_pct, 1)}٪</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-amber-300 via-emerald-400 to-teal-500 transition-all duration-700"
                        style={{ width: `${Math.min(100, p.progress_pct || 0)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 3: Macro KPIs + Top Performers Summary */}
          {slide === 3 && (
            <div className="relative z-10 space-y-6 py-4 animate-fade-up">
              <div className="text-center">
                <h2 className="text-2xl font-black">خلاصه پیشرفت و شاخص‌های کلان طرح هزار روستا</h2>
              </div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: "روستاهای شناسنامه‌دار", val: formatFaNumber(dashboard?.villages_count ?? 0), icon: MapPin, color: "text-emerald-300" },
                  { label: "کل پروژه‌ها و طرح‌ها", val: formatFaNumber(dashboard?.projects_count ?? 0), icon: Layers, color: "text-amber-300" },
                  { label: "میانگین پیشرفت کل", val: `${formatFaNumber(dashboard?.avg_progress_pct ?? 0, 1)}٪`, icon: TrendingUp, color: "text-sky-300" },
                  { label: "طرح‌های در حال اجرا", val: formatFaNumber(dashboard?.projects_by_status?.in_progress ?? 0), icon: Activity, color: "text-teal-300" },
                ].map((k) => {
                  const Icon = k.icon;
                  return (
                    <div key={k.label} className="rounded-3xl border border-white/15 bg-white/10 p-6 text-center backdrop-blur-md">
                      <Icon className={`mx-auto mb-2 h-7 w-7 ${k.color}`} />
                      <div className="text-3xl font-black text-white tabular-nums">{k.val}</div>
                      <div className="mt-1.5 text-xs text-slate-200">{k.label}</div>
                    </div>
                  );
                })}
              </div>

              <TopPerformersSection variant="compact" endpoint="/analytics/top-performers" />
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
