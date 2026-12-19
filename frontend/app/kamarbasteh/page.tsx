"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Compass,
  Layers,
  Loader2,
  MapPin,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatFaNumber } from "@/lib/persian";
import { GeoFeatureCollection } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { getWorkflowStageMeta } from "@/components/villages/WorkflowPipelinePanel";
import type { HeatmapPoint } from "@/components/gis/IranMap";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs">
      در حال بارگذاری نقشه حرارتی مناطق...
    </div>
  ),
});

interface KamarVillage {
  id: number;
  name: string;
  code: string;
  county_name: string;
  workflow_stage: string;
  composite_score: number;
  projects_count: number;
  avg_progress_pct: number;
}

interface KamarRegion {
  county_name: string;
  villages_count: number;
  projects_count: number;
  avg_progress_pct: number;
  villages: KamarVillage[];
}

interface KamarMember {
  id: number;
  name: string;
  email: string;
  phone: string;
  is_assigned: boolean;
  counties: string[];
  regions_count?: number;
  regions?: KamarRegion[];
  villages_count: number;
  projects_count: number;
  avg_progress_pct: number;
  villages: KamarVillage[];
}

interface KamarProvince {
  province_id: number;
  province_name: string;
  center_lat: number;
  center_lng: number;
  kamarbasteh_count: number;
  counties: string[];
  counties_count: number;
  villages_count: number;
  projects_count: number;
  avg_progress_pct: number;
  kamarbastehs: KamarMember[];
}

interface HierarchyPayload {
  is_self_view: boolean;
  summary: {
    total_kamarbastehs: number;
    provinces_covered: number;
    regions_covered: number;
    villages_covered: number;
    projects_count: number;
    avg_progress_pct: number;
  };
  provinces: KamarProvince[];
  heatmap_projects: HeatmapPoint[];
  heatmap_progress: HeatmapPoint[];
}

export default function KamarbastehPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<HierarchyPayload | null>(null);
  const [gisCollection, setGisCollection] = useState<GeoFeatureCollection | null>(null);
  const [selectedProvinceId, setSelectedProvinceId] = useState<number | null>(null);
  const [selectedKamarKey, setSelectedKamarKey] = useState<string | null>(null);
  const [mapFlyCoords, setMapFlyCoords] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, gRes] = await Promise.all([
        apiFetch<HierarchyPayload>("/kamarbasteh/hierarchy"),
        apiFetch<GeoFeatureCollection>("/gis/layers").catch(() => ({ data: { type: "FeatureCollection", features: [], zones: [] } as GeoFeatureCollection })),
      ]);
      setData(hRes.data);
      setGisCollection(gRes.data);
      if (hRes.data.provinces.length > 0) {
        const firstProv = hRes.data.provinces[0];
        setSelectedProvinceId(firstProv.province_id);
        if (firstProv.kamarbastehs.length > 0) {
          setSelectedKamarKey(`${firstProv.province_id}_${firstProv.kamarbastehs[0].id}`);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت ساختار سلسله‌مراتبی کمربسته‌ها.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const t = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(t);
  }, [user, loadData]);

  const activeProvince = data?.provinces.find((p) => p.province_id === selectedProvinceId) ?? data?.provinces[0] ?? null;
  const activeKamar =
    activeProvince?.kamarbastehs.find((k) => `${activeProvince.province_id}_${k.id}` === selectedKamarKey) ??
    activeProvince?.kamarbastehs[0] ??
    null;

  return (
    <AppShell
      title="مدیریت کمربسته‌ها، مناطق و روستاهای تحت پوشش"
      subtitle="نمای سلسله‌مراتبی استان ← کمربسته ← منطقه و روستا همراه با نقشه حرارتی طرح‌ها و پیشرفت"
      actions={
        <Link
          href="/villages"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Compass className="h-4 w-4" />
          ورود به چرخه‌کار پرونده روستاها
        </Link>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}

      {loading || !data ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <div className="space-y-5">
          {data.is_self_view && (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              شما در نمای اختصاصی کمربسته هستید؛ صرفاً استان، منطقه و روستاهای تحت پوشش خودتان نمایش داده می‌شود.
            </div>
          )}

          {/* Top KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            {[
              { label: "کل کمربسته‌ها", val: formatFaNumber(data.summary.total_kamarbastehs), icon: UserCheck, color: "text-purple-700 bg-purple-50" },
              { label: "استان‌های تحت پوشش", val: formatFaNumber(data.summary.provinces_covered), icon: MapPin, color: "text-sky-700 bg-sky-50" },
              { label: "مناطق / شهرستان‌ها", val: formatFaNumber(data.summary.regions_covered), icon: Compass, color: "text-indigo-700 bg-indigo-50" },
              { label: "روستاهای تحت پوشش", val: formatFaNumber(data.summary.villages_covered), icon: Users, color: "text-emerald-700 bg-emerald-50" },
              { label: "کل طرح‌های مناطق", val: formatFaNumber(data.summary.projects_count), icon: Layers, color: "text-amber-700 bg-amber-50" },
              { label: "میانگین پیشرفت", val: `${formatFaNumber(data.summary.avg_progress_pct, 1)}٪`, icon: TrendingUp, color: "text-teal-700 bg-teal-50" },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div
                  key={k.label}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">{k.label}</span>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${k.color}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-black text-[var(--text-primary)] tabular-nums">{k.val}</div>
                </div>
              );
            })}
          </div>

          {/* 3-Column Interactive Hierarchical Drilldown */}
          <div className="grid items-stretch gap-4 lg:grid-cols-12">
            {/* Column 1: Provinces */}
            <div className="lg:col-span-4">
              <Card
                className="flex h-full flex-col"
                title="۱. استان‌های تحت پوشش"
                subtitle="برای دیدن کمربسته‌ها و تمرکز نقشه، استان را انتخاب کنید"
              >
                <div className="max-h-[420px] space-y-2 overflow-y-auto pl-1">
                  {data.provinces.map((prov) => {
                    const active = activeProvince?.province_id === prov.province_id;
                    return (
                      <button
                        key={prov.province_id}
                        type="button"
                        onClick={() => {
                          setSelectedProvinceId(prov.province_id);
                          if (prov.kamarbastehs.length > 0) {
                            setSelectedKamarKey(`${prov.province_id}_${prov.kamarbastehs[0].id}`);
                          }
                          if (prov.center_lat && prov.center_lng) {
                            setMapFlyCoords({ lat: prov.center_lat, lng: prov.center_lng, zoom: 7 });
                          }
                        }}
                        className={`w-full rounded-xl border p-3 text-right text-xs transition ${
                          active
                            ? "border-emerald-500 bg-emerald-50/70 shadow-sm dark:bg-emerald-950/30"
                            : "border-[var(--border-color)] bg-[var(--bg-canvas)] hover:border-emerald-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[var(--text-primary)]">استان {prov.province_name}</span>
                          <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                            {formatFaNumber(prov.kamarbasteh_count)} کمربسته
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                          <span>{formatFaNumber(prov.counties_count)} منطقه</span>
                          <span>•</span>
                          <span>{formatFaNumber(prov.villages_count)} روستا</span>
                          <span>•</span>
                          <span>{formatFaNumber(prov.projects_count)} طرح</span>
                        </div>
                        <div className="mt-2 space-y-1">
                          <div className="flex justify-between text-[10px] font-bold">
                            <span>میانگین پیشرفت طرح‌ها</span>
                            <span className="text-emerald-700">{formatFaNumber(prov.avg_progress_pct, 1)}٪</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all"
                              style={{ width: `${Math.min(100, prov.avg_progress_pct)}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* Column 2: Kamarbastehs in Selected Province */}
            <div className="lg:col-span-4">
              <Card
                className="flex h-full flex-col"
                title={`۲. کمربسته‌های استان ${activeProvince?.province_name || ""}`}
                subtitle="روی هر کمربسته کلیک کنید تا مناطق و روستاهای او نمایش داده شود"
              >
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pl-1">
                  {(activeProvince?.kamarbastehs || []).map((km) => {
                    const key = `${activeProvince?.province_id}_${km.id}`;
                    const active = activeKamar?.id === km.id && activeKamar?.name === km.name;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedKamarKey(key)}
                        className={`w-full rounded-xl border p-3.5 text-right text-xs transition ${
                          active
                            ? "border-purple-500 bg-purple-50/70 shadow-sm dark:bg-purple-950/30"
                            : "border-[var(--border-color)] bg-[var(--bg-canvas)] hover:border-purple-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-xs font-black text-white">
                              <UserCheck className="h-4 w-4" />
                            </span>
                            <div>
                              <div className="font-extrabold text-[var(--text-primary)]">{km.name}</div>
                              {km.email && <div className="font-mono text-[10px] text-[var(--text-secondary)]" dir="ltr">{km.email}</div>}
                            </div>
                          </div>
                          <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {formatFaNumber(km.avg_progress_pct, 1)}٪
                          </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {km.counties.map((c) => (
                            <span key={c} className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                              منطقه: {c}
                            </span>
                          ))}
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{formatFaNumber(km.villages_count)} روستای تحت پوشش</span>
                          <span>{formatFaNumber(km.projects_count)} طرح</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* Column 3: Sub-hierarchy — Covered Regions & Villages */}
            <div className="lg:col-span-4">
              <Card
                className="flex h-full flex-col"
                title={`۳. زیرمجموعه ${activeKamar?.name || ""}`}
                subtitle="مناطق زیر پوشش (شهرستان) و روستاهای زیرمجموعه هر منطقه"
              >
                <div className="max-h-[420px] space-y-3 overflow-y-auto pl-1">
                  {(() => {
                    const regions: KamarRegion[] =
                      activeKamar?.regions && activeKamar.regions.length > 0
                        ? activeKamar.regions
                        : Object.entries(
                            (activeKamar?.villages || []).reduce<Record<string, KamarVillage[]>>((acc, v) => {
                              const k = v.county_name || "بخش مرکزی";
                              (acc[k] ||= []).push(v);
                              return acc;
                            }, {})
                          ).map(([county_name, vs]) => {
                            const projCount = vs.reduce((s, x) => s + x.projects_count, 0);
                            const avg =
                              projCount > 0
                                ? Math.round((vs.reduce((s, x) => s + x.avg_progress_pct * x.projects_count, 0) / projCount) * 10) / 10
                                : 0;
                            return {
                              county_name,
                              villages_count: vs.length,
                              projects_count: projCount,
                              avg_progress_pct: avg,
                              villages: vs,
                            };
                          });

                    if (regions.length === 0) {
                      return (
                        <div className="rounded-xl border border-dashed border-[var(--border-color)] p-6 text-center text-xs text-[var(--text-secondary)]">
                          هنوز منطقه یا روستایی به این کمربسته اختصاص داده نشده است.
                        </div>
                      );
                    }

                    return regions.map((reg) => (
                      <div
                        key={reg.county_name}
                        className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/20"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2">
                          <div className="flex items-center gap-1.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
                              <MapPin className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <div className="text-xs font-extrabold text-[var(--text-primary)]">
                                منطقه / شهرستان {reg.county_name}
                              </div>
                              <div className="text-[10px] text-[var(--text-secondary)]">
                                {formatFaNumber(reg.villages_count)} روستا • {formatFaNumber(reg.projects_count)} طرح
                              </div>
                            </div>
                          </div>
                          <span className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700 shadow-xs dark:bg-slate-900">
                            {formatFaNumber(reg.avg_progress_pct, 1)}٪
                          </span>
                        </div>

                        <div className="mr-3 space-y-2 border-r-2 border-sky-300/80 pr-2.5 dark:border-sky-700">
                          {reg.villages.map((v) => {
                            const stMeta = getWorkflowStageMeta(v.workflow_stage);
                            return (
                              <div
                                key={v.id}
                                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 text-xs transition hover:border-emerald-400"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="font-extrabold text-[var(--text-primary)]">روستای {v.name}</div>
                                    <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                                      کد {v.code} • امتیاز{" "}
                                      <strong className="text-emerald-700">{formatFaNumber(v.composite_score, 1)}</strong>
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full bg-gradient-to-l ${stMeta.color} px-2 py-0.5 text-[9px] font-bold text-white`}
                                  >
                                    {stMeta.short}
                                  </span>
                                </div>
                                <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                                  <span>{formatFaNumber(v.projects_count)} طرح</span>
                                  <span>پیشرفت {formatFaNumber(v.avg_progress_pct, 1)}٪</span>
                                </div>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                  <div
                                    className="h-full rounded-full bg-emerald-600"
                                    style={{ width: `${Math.min(100, v.avg_progress_pct)}%` }}
                                  />
                                </div>
                                <div className="mt-2 flex justify-end">
                                  <Link
                                    href={`/villages/${v.id}`}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:underline"
                                  >
                                    مشاهده شناسنامه روستا
                                    <ArrowLeft className="h-3 w-3" />
                                  </Link>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </Card>
            </div>
          </div>

          {/* Thermal Heatmap + Progress Bar Chart (Both Map & Chart for Covered Regions) */}
          <div className="grid items-stretch gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Card
                className="flex h-full flex-col"
                title="نقشه حرارتی مناطق تحت پوشش کمربسته‌ها"
                subtitle="دکمه‌های بالای نقشه: عادی / حرارتی طرح‌ها / حرارتی تیکت‌ها / حذف پهنه‌بندی"
              >
                {gisCollection && (
                  <IranMap
                    features={gisCollection.features || []}
                    zones={gisCollection.zones || []}
                    projectHeatmap={data.heatmap_projects}
                    ticketHeatmap={data.heatmap_progress}
                    flyToCoords={mapFlyCoords}
                    heightClass="h-[420px]"
                    showZones
                  />
                )}
              </Card>
            </div>

            <div className="lg:col-span-5">
              <Card
                className="flex h-full flex-col"
                title="نمودار پیشرفت و تعداد طرح مناطق"
                subtitle="مقایسه درصدی پیشرفت و تعداد طرح استان‌های تحت پوشش"
              >
                <div className="max-h-[420px] space-y-3 overflow-y-auto pl-1 text-xs">
                  {data.provinces.map((prov) => (
                    <div
                      key={prov.province_id}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>استان {prov.province_name}</span>
                        <span className="text-emerald-700 tabular-nums">{formatFaNumber(prov.avg_progress_pct, 1)}٪ پیشرفت</span>
                      </div>
                      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600 transition-all duration-500"
                          style={{ width: `${Math.min(100, prov.avg_progress_pct)}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                        <span>{formatFaNumber(prov.kamarbasteh_count)} کمربسته • {formatFaNumber(prov.villages_count)} روستا</span>
                        <span className="font-bold text-sky-700">{formatFaNumber(prov.projects_count)} طرح</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                  <Activity className="h-3.5 w-3.5 text-emerald-600" />
                  محدوده تحت پوشش به‌صورت زنده هم در چارت و هم روی نقشه نمایش داده می‌شود.
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
