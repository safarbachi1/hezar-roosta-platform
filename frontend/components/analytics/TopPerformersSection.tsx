"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  Building2,
  Check,
  Compass,
  Layers,
  Loader2,
  MapPin,
  Scale,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatFaNumber } from "@/lib/persian";

export interface TopPerformerItem {
  id: number;
  name: string;
  subtitle: string;
  sector?: string;
  projects_count: number;
  villages_count: number;
  regions_count?: number;
  kamarbasteh_count?: number;
  avg_progress_pct: number;
  effectiveness_score: number;
  effectiveness_source: "evaluation" | "composite_score";
  jobs_created?: number;
  avg_income_growth_pct?: number;
}

export interface TopPerformersPayload {
  is_public: boolean;
  generated_at: string;
  summary: {
    top_company: string | null;
    top_kamarbasteh: string | null;
    top_province: string | null;
    top_city: string | null;
  };
  companies: TopPerformerItem[];
  kamarbastehs: TopPerformerItem[];
  provinces: TopPerformerItem[];
  cities: TopPerformerItem[];
}

type CategoryKey = "companies" | "kamarbastehs" | "provinces" | "cities";
type MetricKey = "projects_count" | "avg_progress_pct" | "effectiveness_score";

const CATEGORY_TABS: Array<{ key: CategoryKey; label: string; short: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "companies", label: "شرکت‌ها", short: "شرکت‌ها", icon: Building2 },
  { key: "kamarbastehs", label: "راهبران (کمربسته‌ها)", short: "راهبر (کمربسته)", icon: UserCheck },
  { key: "provinces", label: "استان‌ها", short: "استان‌ها", icon: MapPin },
  { key: "cities", label: "شهرها و شهرستان‌ها", short: "شهرها", icon: Compass },
];

const METRIC_OPTIONS: Array<{ key: MetricKey; label: string; unit: string; color: string; barClass: string }> = [
  {
    key: "projects_count",
    label: "تعداد طرح‌ها",
    unit: "طرح",
    color: "text-sky-700 dark:text-sky-300",
    barClass: "from-sky-500 to-cyan-400",
  },
  {
    key: "avg_progress_pct",
    label: "میانگین پیشرفت",
    unit: "٪",
    color: "text-emerald-700 dark:text-emerald-300",
    barClass: "from-emerald-600 to-teal-400",
  },
  {
    key: "effectiveness_score",
    label: "امتیاز اثربخشی",
    unit: "از ۱۰۰",
    color: "text-amber-700 dark:text-amber-300",
    barClass: "from-amber-500 to-yellow-400",
  },
];

interface Props {
  variant?: "public" | "dashboard" | "compact";
  endpoint?: string;
}

export function TopPerformersSection({
  variant = "dashboard",
  endpoint = "/analytics/top-performers",
}: Props) {
  const [data, setData] = useState<TopPerformersPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<CategoryKey>("companies");
  const [metric, setMetric] = useState<MetricKey>("effectiveness_score");
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<TopPerformersPayload>(endpoint)
      .then((res) => {
        if (!active) return;
        setData(res.data);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [endpoint]);

  const sortedItems = useMemo(() => {
    if (!data) return [];
    const list = [...(data[category] || [])];
    list.sort((a, b) => {
      const av = Number(a[metric] || 0);
      const bv = Number(b[metric] || 0);
      if (bv !== av) return bv - av;
      if (b.avg_progress_pct !== a.avg_progress_pct) return b.avg_progress_pct - a.avg_progress_pct;
      return b.projects_count - a.projects_count;
    });
    return list;
  }, [data, category, metric]);

  const displayItems = useMemo(() => {
    // Keep all items available inside a fixed-height scrollable container
    return sortedItems;
  }, [sortedItems]);

  const maxMetricVal = useMemo(() => {
    if (metric === "avg_progress_pct" || metric === "effectiveness_score") return 100;
    const mx = Math.max(1, ...displayItems.map((i) => i.projects_count));
    return mx;
  }, [displayItems, metric]);

  const activeMetric = METRIC_OPTIONS.find((m) => m.key === metric) || METRIC_OPTIONS[2];

  const comparedItems = useMemo(() => {
    if (selectedIds.length === 0) return displayItems.slice(0, 3);
    const matched = sortedItems.filter((i) => selectedIds.includes(i.id));
    return matched.length > 0 ? matched : displayItems.slice(0, 3);
  }, [selectedIds, sortedItems, displayItems]);

  const maxCompareProjects = useMemo(
    () => Math.max(1, ...comparedItems.map((i) => i.projects_count)),
    [comparedItems]
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleCategoryChange = (next: CategoryKey) => {
    setCategory(next);
    setSelectedIds([]);
  };

  const formatMetricValue = (item: TopPerformerItem, key: MetricKey) => {
    if (key === "projects_count") return `${formatFaNumber(item.projects_count)} طرح`;
    if (key === "avg_progress_pct") return `${formatFaNumber(item.avg_progress_pct, 1)}٪`;
    return `${formatFaNumber(item.effectiveness_score, 1)}`;
  };

  const getRankBadge = (idx: number) => {
    if (idx === 0) return "bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-sm";
    if (idx === 1) return "bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900 shadow-sm";
    if (idx === 2) return "bg-gradient-to-br from-orange-300 to-amber-700 text-white shadow-sm";
    return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  };

  if (loading) {
    return (
      <div className={`flex items-center justify-center rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] py-12 ${variant === "compact" ? "bg-white/5 border-white/10 text-white" : ""}`}>
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const isCompact = variant === "compact";
  const isPublic = variant === "public";

  return (
    <section
      id={isPublic ? "top-performers-section" : undefined}
      className={
        isCompact
          ? "rounded-2xl border border-white/15 bg-white/8 p-4 text-white backdrop-blur-md"
          : isPublic
          ? "relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-bl from-white via-emerald-50/35 to-amber-50/30 p-6 shadow-lg dark:border-emerald-900/50 dark:from-slate-900 dark:via-emerald-950/25 dark:to-slate-900 sm:p-8"
          : "rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-sm"
      }
    >
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              isCompact
                ? "bg-amber-400/20 text-amber-300"
                : "bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-md"
            }`}
          >
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-lg font-black sm:text-xl ${isCompact ? "text-white" : "text-[var(--text-primary)]"}`}>
                برترین‌ها
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  isCompact
                    ? "bg-amber-400/20 text-amber-200"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                بر اساس داده‌های زنده سامانه
              </span>
            </div>
            <p className={`mt-0.5 text-xs ${isCompact ? "text-slate-300" : "text-[var(--text-secondary)]"}`}>
              مقایسه رتبه‌بندی شرکت‌ها، راهبران (کمربسته‌ها)، استان‌ها و شهرها از نظر تعداد طرح، پیشرفت و اثربخشی
            </p>
          </div>
        </div>

        {/* Compare Mode Toggle */}
        {!isCompact && (
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              compareMode
                ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                : "border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-emerald-400"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            {compareMode ? "بستن مقایسه هم‌زمان" : "مقایسه هم‌زمان"}
          </button>
        )}
      </div>

      {/* Top Leaders Strip (Public & Dashboard) */}
      {!isCompact && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "شرکت برتر", value: data.summary.top_company, icon: Building2, accent: "from-sky-500/15 to-sky-500/5 border-sky-200/70 text-sky-700 dark:border-sky-900/50 dark:text-sky-300" },
            { label: "راهبر (کمربسته) برتر", value: data.summary.top_kamarbasteh, icon: UserCheck, accent: "from-purple-500/15 to-purple-500/5 border-purple-200/70 text-purple-700 dark:border-purple-900/50 dark:text-purple-300" },
            { label: "استان برتر", value: data.summary.top_province, icon: MapPin, accent: "from-emerald-500/15 to-emerald-500/5 border-emerald-200/70 text-emerald-700 dark:border-emerald-900/50 dark:text-emerald-300" },
            { label: "شهر / شهرستان برتر", value: data.summary.top_city, icon: Award, accent: "from-amber-500/15 to-amber-500/5 border-amber-200/70 text-amber-700 dark:border-amber-900/50 dark:text-amber-300" },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className={`rounded-2xl border bg-gradient-to-l p-3.5 ${card.accent}`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span>{card.label}</span>
                  <Icon className="h-4 w-4 opacity-80" />
                </div>
                <div className="mt-1.5 truncate text-xs font-black text-[var(--text-primary)]">
                  {card.value || "در حال تکمیل"}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Controls: Category Tabs + Metric Switcher */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          className={`inline-flex flex-wrap gap-1 rounded-2xl border p-1 ${
            isCompact
              ? "border-white/15 bg-slate-950/40"
              : "border-[var(--border-color)] bg-[var(--bg-subtle)]"
          }`}
        >
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = category === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleCategoryChange(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? isCompact
                      ? "bg-amber-400 text-slate-950 shadow-sm"
                      : "bg-emerald-600 text-white shadow-sm"
                    : isCompact
                    ? "text-slate-300 hover:bg-white/10"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {isCompact ? tab.short : tab.label}
              </button>
            );
          })}
        </div>

        <div
          className={`inline-flex flex-wrap gap-1 rounded-2xl border p-1 ${
            isCompact
              ? "border-white/15 bg-slate-950/40"
              : "border-[var(--border-color)] bg-[var(--bg-surface)]"
          }`}
        >
          {METRIC_OPTIONS.map((m) => {
            const active = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? isCompact
                      ? "bg-white/20 text-white"
                      : "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                    : isCompact
                    ? "text-slate-300 hover:text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content: Ranking Chart OR Side-by-Side Comparison */}
      <div className={compareMode && !isCompact ? "grid gap-5 lg:grid-cols-12" : ""}>
        <div className={compareMode && !isCompact ? "lg:col-span-6" : ""}>
          {compareMode && !isCompact && (
            <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>روی موارد دلخواه کلیک کنید تا مقایسه شوند (حداکثر ۴ مورد)</span>
              <span className="font-bold text-emerald-700">
                {formatFaNumber(selectedIds.length || Math.min(3, displayItems.length))} مورد انتخاب‌شده
              </span>
            </div>
          )}

          {displayItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-color)] py-10 text-center text-xs text-[var(--text-secondary)]">
              داده‌ای برای این دسته ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-2">
              {displayItems.length > (isCompact ? 5 : 8) && (
                <div className={`flex items-center justify-between text-[10px] font-bold ${isCompact ? "text-slate-300" : "text-[var(--text-secondary)]"}`}>
                  <span>نمایش {formatFaNumber(isCompact ? 5 : 8)} مورد از {formatFaNumber(displayItems.length)} مورد</span>
                  <span>برای دیدن بقیه اسکرول کنید ↓</span>
                </div>
              )}
              <div
                className={`space-y-2.5 overflow-y-auto pl-1.5 ${
                  isCompact ? "max-h-[340px]" : "max-h-[520px]"
                }`}
              >
              {displayItems.map((item, idx) => {
                const rawVal = Number(item[metric] || 0);
                const pct = maxMetricVal > 0 ? Math.min(100, Math.round((rawVal / maxMetricVal) * 100)) : 0;
                const isSelected = selectedIds.includes(item.id);
                return (
                  <div
                    key={`${category}-${item.id}`}
                    onClick={() => compareMode && !isCompact && toggleSelect(item.id)}
                    className={`rounded-2xl border p-3 transition-all ${
                      compareMode && !isCompact ? "cursor-pointer" : ""
                    } ${
                      isCompact
                        ? "border-white/10 bg-white/5 hover:border-amber-300/40"
                        : isSelected
                        ? "border-emerald-500 bg-emerald-50/70 shadow-sm dark:bg-emerald-950/30"
                        : "border-[var(--border-color)] bg-[var(--bg-surface)] hover:border-emerald-300"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-black ${getRankBadge(idx)}`}
                        >
                          {isSelected && compareMode ? <Check className="h-3.5 w-3.5" /> : formatFaNumber(idx + 1)}
                        </span>
                        <div className="min-w-0">
                          <div className={`truncate text-xs font-extrabold ${isCompact ? "text-white" : "text-[var(--text-primary)]"}`}>
                            {item.name}
                          </div>
                          <div className={`truncate text-[10px] ${isCompact ? "text-slate-300" : "text-[var(--text-secondary)]"}`}>
                            {item.subtitle}
                            {" • "}
                            {formatFaNumber(item.villages_count)} روستا
                            {" • "}
                            {formatFaNumber(item.projects_count)} طرح
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-left">
                        <div className={`text-sm font-black tabular-nums ${isCompact ? "text-amber-300" : activeMetric.color}`}>
                          {formatMetricValue(item, metric)}
                        </div>
                        <div className={`text-[10px] ${isCompact ? "text-slate-400" : "text-[var(--text-secondary)]"}`}>
                          {metric === "effectiveness_score"
                            ? item.effectiveness_source === "evaluation"
                              ? "ارزیابی اثربخشی"
                              : "امتیاز ترکیبی"
                            : activeMetric.label}
                        </div>
                      </div>
                    </div>

                    <div className={`h-2.5 overflow-hidden rounded-full ${isCompact ? "bg-white/10" : "bg-slate-200/80 dark:bg-slate-800"}`}>
                      <div
                        className={`h-full rounded-full bg-gradient-to-l ${activeMetric.barClass} transition-all duration-700 ease-out`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          )}
        </div>

        {/* Grouped Vertical Comparison Chart */}
        {compareMode && !isCompact && (
          <div className="lg:col-span-6">
            <div className="flex h-full flex-col justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-[var(--text-primary)]">
                    <BarChart3 className="h-4 w-4 text-emerald-600" />
                    نمودار مقایسه هم‌زمان شاخص‌ها
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> تعداد طرح
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> پیشرفت ٪
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> اثربخشی
                    </span>
                  </div>
                </div>

                {/* Vertical Grouped Bars */}
                <div className="grid h-56 grid-flow-col items-end gap-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 pb-3 pt-6">
                  {comparedItems.map((it) => {
                    const pPct = Math.max(6, Math.round((it.projects_count / maxCompareProjects) * 100));
                    const prPct = Math.max(6, Math.round(it.avg_progress_pct));
                    const efPct = Math.max(6, Math.round(it.effectiveness_score));
                    return (
                      <div key={it.id} className="flex h-full flex-col items-center justify-end gap-2">
                        <div className="flex h-full w-full max-w-[92px] items-end justify-center gap-1.5">
                          <div className="group relative flex h-full w-5 items-end" title={`تعداد طرح: ${it.projects_count}`}>
                            <div
                              className="w-full rounded-t-lg bg-gradient-to-t from-sky-600 to-cyan-400 transition-all duration-700"
                              style={{ height: `${pPct}%` }}
                            />
                          </div>
                          <div className="group relative flex h-full w-5 items-end" title={`پیشرفت: ${it.avg_progress_pct}%`}>
                            <div
                              className="w-full rounded-t-lg bg-gradient-to-t from-emerald-600 to-teal-400 transition-all duration-700"
                              style={{ height: `${prPct}%` }}
                            />
                          </div>
                          <div className="group relative flex h-full w-5 items-end" title={`اثربخشی: ${it.effectiveness_score}`}>
                            <div
                              className="w-full rounded-t-lg bg-gradient-to-t from-amber-500 to-yellow-300 transition-all duration-700"
                              style={{ height: `${efPct}%` }}
                            />
                          </div>
                        </div>
                        <span className="max-w-[100px] truncate text-center text-[10px] font-bold text-[var(--text-primary)]">
                          {it.name.replace(/^استان\s+/, "")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Comparison Table */}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-right text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                      <th className="py-1.5 font-bold">عنوان</th>
                      <th className="py-1.5 text-center font-bold">
                        <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3 text-sky-600" /> طرح</span>
                      </th>
                      <th className="py-1.5 text-center font-bold">
                        <span className="inline-flex items-center gap-1"><TrendingUp className="h-3 w-3 text-emerald-600" /> پیشرفت</span>
                      </th>
                      <th className="py-1.5 text-center font-bold">
                        <span className="inline-flex items-center gap-1"><Award className="h-3 w-3 text-amber-600" /> اثربخشی</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {comparedItems.map((it) => (
                      <tr key={`row-${it.id}`}>
                        <td className="py-2 font-bold text-[var(--text-primary)]">{it.name}</td>
                        <td className="py-2 text-center font-bold text-sky-700 tabular-nums">{formatFaNumber(it.projects_count)}</td>
                        <td className="py-2 text-center font-bold text-emerald-700 tabular-nums">{formatFaNumber(it.avg_progress_pct, 1)}٪</td>
                        <td className="py-2 text-center font-bold text-amber-700 tabular-nums">{formatFaNumber(it.effectiveness_score, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
