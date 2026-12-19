"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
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
import { DashboardData, GeoFeatureCollection, Project } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { SectorBadge } from "@/components/ui/Badge";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => <div className="flex h-[380px] items-center justify-center text-xs text-white/70">در حال بارگذاری نقشه...</div>,
});

const SLIDES = [
  { id: 0, title: "ساختار سلسله‌مراتبی هلدینگ" },
  { id: 1, title: "نقشه زنده و لایه حرارتی طرح‌ها" },
  { id: 2, title: "طرح‌های فعال و با رشد بالا" },
  { id: 3, title: "آمار کلان پیشرفت و عملکرد" },
];

export default function ExecutiveReportPage() {
  const { user } = useAuth();
  const [slide, setSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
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
      apiFetch<GeoFeatureCollection>("/gis/layers"),
      apiFetch<{
        project_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; active_count?: number; intensity: number }>;
        ticket_heatmap: Array<{ province_id?: number; province_name: string; lat: number; lng: number; count: number; intensity: number }>;
      }>("/gis/heatmaps").catch(() => ({ data: { project_heatmap: [], ticket_heatmap: [] } })),
    ])
      .then(([dRes, pRes, gRes, hRes]) => {
        setDashboard(dRes.data);
        setProjects((pRes.data || []).sort((a, b) => (b.progress_pct || 0) - (a.progress_pct || 0)));
        setGisCollection(gRes.data);
        setHeatmaps(hRes.data || { project_heatmap: [], ticket_heatmap: [] });
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setSlide((s) => (s + 1) % SLIDES.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  const topProjects = projects.slice(0, 5);

  return (
    <AppShell
      title="داشبورد گزارش‌دهی ویژه مدیران بالاسری"
      subtitle="نمای موشن‌گرافیک سلسله‌مراتب سازمانی، پراکندگی حرارتی طرح‌ها، پروژه‌های با رشد بالا و آمار پیشرفت"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoPlay ? "توقف پخش خودکار" : "پخش خودکار ارائه"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Slide Controls */}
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
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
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

        {/* Main Animated Briefing Stage */}
        <div className="relative overflow-hidden rounded-3xl border border-emerald-200/60 bg-gradient-to-br from-[#06231d] via-[#0a362e] to-[#0f172a] p-6 text-white shadow-2xl min-h-[460px]">
          <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl animate-pulse" />
          <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl animate-pulse" />

          {/* SLIDE 0: Animated Organizational Hierarchy */}
          {slide === 0 && (
            <div className="relative z-10 flex h-full flex-col items-center justify-center space-y-8 py-4 animate-fade-up">
              <div className="text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[11px] font-bold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  سلسله‌مراتب زنده راهبری طرح هزار روستا
                </span>
                <h2 className="mt-2 text-2xl font-black">معماری فرماندهی و جریان داده از هلدینگ تا روستا</h2>
              </div>

              {/* Tree Level 1 */}
              <div className="flex flex-col items-center">
                <div className="rounded-2xl border border-amber-300/50 bg-amber-400/20 px-8 py-4 text-center shadow-[0_0_30px_rgba(251,191,36,0.25)] backdrop-blur-md">
                  <Building2 className="mx-auto mb-1 h-6 w-6 text-amber-300" />
                  <div className="text-sm font-black">هلدینگ اقتصاد مردمی</div>
                  <div className="text-[11px] text-amber-100">تصویب کلان، نظارت و گزارش بالاسری‌ها</div>
                </div>
                <div className="h-8 w-0.5 bg-gradient-to-b from-amber-300 to-emerald-400 animate-pulse" />
              </div>

              {/* Tree Level 2 */}
              <div className="grid w-full max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
                {Object.entries(SECTOR_LABELS).map(([key, label]) => (
                  <div
                    key={key}
                    className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-3.5 text-center backdrop-blur-md transition hover:-translate-y-1"
                  >
                    <Layers className="mx-auto mb-1 h-5 w-5 text-emerald-300" />
                    <div className="text-xs font-extrabold">{label}</div>
                    <div className="mt-0.5 text-[10px] text-emerald-100">
                      {formatFaNumber(dashboard?.projects_by_sector?.[key] ?? 0)} طرح ثبت‌شده
                    </div>
                  </div>
                ))}
              </div>

              <div className="h-6 w-0.5 bg-gradient-to-b from-emerald-400 to-sky-400 animate-pulse" />

              {/* Tree Level 3 */}
              <div className="grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-sky-400/35 bg-sky-500/15 p-3.5 text-center">
                  <MapPin className="mx-auto mb-1 h-5 w-5 text-sky-300" />
                  <div className="text-xs font-extrabold">نمایندگان استانی</div>
                  <div className="text-[10px] text-sky-100">انتخاب و ارسال روستاها</div>
                </div>
                <div className="rounded-2xl border border-purple-400/35 bg-purple-500/15 p-3.5 text-center">
                  <Users className="mx-auto mb-1 h-5 w-5 text-purple-300" />
                  <div className="text-xs font-extrabold">کمربسته‌ها و دانای روستا</div>
                  <div className="text-[10px] text-purple-100">شناسنامه عمومی، خاص و معرفی عناصر</div>
                </div>
                <div className="rounded-2xl border border-teal-400/35 bg-teal-500/15 p-3.5 text-center">
                  <Activity className="mx-auto mb-1 h-5 w-5 text-teal-300" />
                  <div className="text-xs font-extrabold">اجرا و پایش میدانی</div>
                  <div className="text-[10px] text-teal-100">{formatFaNumber(dashboard?.villages_count ?? 0)} روستای تحت پایش</div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 1: Live Map + Thermal Heatmap */}
          {slide === 1 && (
            <div className="relative z-10 space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-black">تراکم طرح‌ها در پهنه نقشه ایران (به همراه لایه حرارتی)</h2>
                  <p className="text-xs text-emerald-100">برای دیدن مناطق پرتراکم (قرمز تا آبی)، از کلید «حرارتی طرح‌ها» یا «حرارتی تیکت‌ها» روی نقشه استفاده کنید.</p>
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
                  heightClass="h-[380px]"
                  showZones
                />
              )}
            </div>
          )}

          {/* SLIDE 2: Active & High-Growth Projects */}
          {slide === 2 && (
            <div className="relative z-10 space-y-5 animate-fade-up">
              <div>
                <h2 className="text-xl font-black">طرح‌های فعال و پیشرو با بالاترین درصد رشد</h2>
                <p className="text-xs text-emerald-100">رتبه‌بندی زنده بر اساس پیشرفت فیزیکی گزارش‌شده و تأییدشده</p>
              </div>
              <div className="space-y-3">
                {topProjects.map((p, idx) => (
                  <div key={p.id} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400 text-xs font-black text-slate-950">
                          {formatFaNumber(idx + 1)}
                        </span>
                        <span className="text-sm font-extrabold">{p.title}</span>
                        <SectorBadge sector={p.sector} />
                      </div>
                      <span className="text-base font-black text-emerald-300 tabular-nums">
                        {formatFaNumber(p.progress_pct, 1)}٪ پیشرفت
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-white/15">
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

          {/* SLIDE 3: Macro Executive KPI Summary */}
          {slide === 3 && (
            <div className="relative z-10 flex h-full flex-col justify-center space-y-6 py-4 animate-fade-up">
              <div className="text-center">
                <h2 className="text-2xl font-black">جمع‌بندی پیشرفت و شاخص‌های کلان سامانه</h2>
                <p className="mt-1 text-xs text-emerald-100">آخرین آمار واقعی استخراج‌شده از پایگاه داده یکپارچه طرح هزار روستا</p>
              </div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: "کل روستاهای شناسنامه‌دار", val: formatFaNumber(dashboard?.villages_count ?? 0), icon: MapPin, color: "text-emerald-300" },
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
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
