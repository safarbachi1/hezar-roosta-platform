"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Compass, ExternalLink, FileSpreadsheet, Layers, Loader2, MapPin, Navigation } from "lucide-react";
import { apiFetch, ApiError, downloadReportExport } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  PROJECT_STATUS_LABELS,
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  WATER_STATUS_LABELS,
  formatFaNumber,
  formatRial,
} from "@/lib/persian";
import {
  GeoFeature,
  GeoFeatureCollection,
  GeoZoneFeature,
  GisDensityRow,
  GisProvinceCompare,
  Organization,
  Province,
} from "@/lib/types";
import type { MapStyleMode } from "@/components/gis/IranMap";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { HorizontalBarChart } from "@/components/ui/Charts";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[540px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs">
      در حال بارگذاری نقشه جامع GIS ایران...
    </div>
  ),
});

export default function GisPage() {
  const { user } = useAuth();
  const [collection, setCollection] = useState<GeoFeatureCollection | null>(null);
  const [density, setDensity] = useState<GisDensityRow[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [companies, setCompanies] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Layer toggles & map style
  const [showVillages, setShowVillages] = useState(true);
  const [showActiveProjects, setShowActiveProjects] = useState(true);
  const [showCompletedProjects, setShowCompletedProjects] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [heatmapMode, setHeatmapMode] = useState(false);
  const [colorByCompany, setColorByCompany] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>("osm");

  // Selection & flyTo state
  const [selectedFeature, setSelectedFeature] = useState<GeoFeature | null>(null);
  const [selectedZone, setSelectedZone] = useState<GeoZoneFeature | null>(null);
  const [focusFeatureId, setFocusFeatureId] = useState<string | null>(null);

  // Filters
  const [provinceId, setProvinceId] = useState("");
  const [sector, setSector] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minProgress, setMinProgress] = useState(0);
  const [maxProgress, setMaxProgress] = useState(100);

  // Compare Provinces
  const [provinceA, setProvinceA] = useState("");
  const [provinceB, setProvinceB] = useState("");
  const [compareResult, setCompareResult] = useState<GisProvinceCompare | null>(null);
  const [comparing, setComparing] = useState(false);

  const loadLayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (provinceId) params.set("province_id", provinceId);
      if (sector) params.set("sector", sector);
      if (statusFilter) params.set("status", statusFilter);

      const [layerRes, densityRes] = await Promise.all([
        apiFetch<GeoFeatureCollection>(`/gis/layers?${params.toString()}`),
        apiFetch<GisDensityRow[]>("/gis/analytics/density"),
      ]);
      setCollection(layerRes.data);
      setDensity(densityRes.data || []);
      setFocusFeatureId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری لایه‌های نقشه GIS.");
    } finally {
      setLoading(false);
    }
  }, [provinceId, sector, statusFilter]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<Province[]>("/iam/provinces"),
      apiFetch<Organization[]>("/iam/organizations"),
    ])
      .then(([provRes, orgRes]) => {
        const provs = provRes.data || [];
        setProvinces(provs);
        if (provs.length >= 2) {
          setProvinceA(String(provs[0].id));
          setProvinceB(String(provs[1].id));
        }
        setCompanies((orgRes.data || []).filter((o) => o.type === "subsidiary"));
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadLayers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadLayers]);

  const filteredFeatures = useMemo(() => {
    if (!collection?.features) return [];
    return collection.features.filter((f) => {
      const p = f.properties;
      if (p.layer === "project") {
        if (companyId && String(p.company_id) !== companyId) return false;
        const pct = Number(p.progress_pct ?? 0);
        if (pct < minProgress || pct > maxProgress) return false;
      }
      return true;
    });
  }, [collection, companyId, minProgress, maxProgress]);

  const projectFeatures = useMemo(
    () => filteredFeatures.filter((f) => f.properties.layer === "project"),
    [filteredFeatures]
  );

  async function handleCompare() {
    if (!provinceA || !provinceB) return;
    setComparing(true);
    setError(null);
    try {
      const res = await apiFetch<GisProvinceCompare>(
        `/gis/analytics/compare?province_a=${provinceA}&province_b=${provinceB}`
      );
      setCompareResult(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در مقایسه منطقه‌ای استان‌ها.");
    } finally {
      setComparing(false);
    }
  }

  function handleFocusFeature(f: GeoFeature) {
    const key = f.id || `${f.properties.layer}-${f.properties.entity_id || f.properties.id}`;
    setSelectedZone(null);
    setSelectedFeature(f);
    setFocusFeatureId(key);
  }

  return (
    <AppShell
      title="نقشه جامع و چندلایه GIS ایران"
      subtitle="پراکندگی روستاها، زون‌های استانی، پروژه‌های فعال/تکمیل‌شده، هیت‌مپ پیشرفت و تحلیل مقایسه‌ای"
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}

      <Card
        title="کنترل لایه‌ها، سبک نقشه و فیلترهای مکانی"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[11px] font-bold">
              {([
                ["osm", "معابر"],
                ["topo", "توپوگرافی"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMapStyle(key)}
                  className={`px-2.5 py-1.5 transition ${
                    mapStyle === key ? "bg-sky-600 text-white" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              <Layers className="h-3.5 w-3.5" />
              {formatFaNumber(filteredFeatures.length)} عارضه مکانی
            </span>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={showZones}
                onChange={(e) => setShowZones(e.target.checked)}
                className="accent-sky-600"
              />
              پهنه‌ها و زون‌های استانی
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={showVillages}
                onChange={(e) => setShowVillages(e.target.checked)}
                className="accent-teal-600"
              />
              همه روستاهای مجاز
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={showActiveProjects}
                onChange={(e) => setShowActiveProjects(e.target.checked)}
                className="accent-sky-600"
              />
              پروژه‌های در حال اجرا / بررسی
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={showCompletedProjects}
                onChange={(e) => setShowCompletedProjects(e.target.checked)}
                className="accent-emerald-600"
              />
              پروژه‌های تکمیل‌شده
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={heatmapMode}
                onChange={(e) => setHeatmapMode(e.target.checked)}
                className="accent-amber-600"
              />
              هیت‌مپ پیشرفت
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={colorByCompany}
                onChange={(e) => setColorByCompany(e.target.checked)}
                className="accent-violet-600"
              />
              رنگ‌بندی بر اساس شرکت
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="">همه بخش‌ها</option>
              {Object.entries(SECTOR_LABELS)
                .filter(([k]) => k !== "holding")
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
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
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="">همه وضعیت‌های پروژه</option>
              {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs">
              <span>پیشرفت:</span>
              <input
                type="number"
                min={0}
                max={100}
                value={minProgress}
                onChange={(e) => setMinProgress(Number(e.target.value))}
                className="w-12 bg-transparent text-center font-mono"
              />
              <span>تا</span>
              <input
                type="number"
                min={0}
                max={100}
                value={maxProgress}
                onChange={(e) => setMaxProgress(Number(e.target.value))}
                className="w-12 bg-transparent text-center font-mono"
              />
              <span>٪</span>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8">
              {loading ? (
                <div className="flex h-[540px] items-center justify-center rounded-2xl border border-[var(--border-color)]">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                </div>
              ) : (
                <IranMap
                  features={filteredFeatures}
                  zones={collection?.zones || []}
                  heightClass="h-[540px]"
                  showVillages={showVillages}
                  showActiveProjects={showActiveProjects}
                  showCompletedProjects={showCompletedProjects}
                  showZones={showZones}
                  heatmapMode={heatmapMode}
                  colorByCompany={colorByCompany}
                  mapStyle={mapStyle}
                  focusFeatureId={focusFeatureId}
                  onSelectFeature={(f) => handleFocusFeature(f)}
                  onSelectZone={(z) => {
                    setSelectedFeature(null);
                    setSelectedZone(z);
                  }}
                  onResetView={() => {
                    setProvinceId("");
                    setSector("");
                    setCompanyId("");
                    setStatusFilter("");
                    setMinProgress(0);
                    setMaxProgress(100);
                    setSelectedFeature(null);
                    setSelectedZone(null);
                    setFocusFeatureId(null);
                  }}
                />
              )}
            </div>

            {/* Interactive Feature Inspector & Quick Fly-To List */}
            <div className="flex h-[540px] flex-col gap-3 lg:col-span-4">
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs shadow-xs">
                {selectedFeature ? (
                  <div className="animate-fade-up space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-sky-600">
                        <Navigation className="h-3.5 w-3.5" />
                        {selectedFeature.properties.code}
                      </span>
                      {selectedFeature.properties.layer === "project" && selectedFeature.properties.status && (
                        <StatusBadge status={selectedFeature.properties.status} />
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-[var(--text-primary)]">
                      {selectedFeature.properties.layer === "village"
                        ? `روستای ${selectedFeature.properties.name}`
                        : selectedFeature.properties.title}
                    </div>
                    {selectedFeature.properties.layer === "village" ? (
                      <div className="space-y-1.5 text-[var(--text-secondary)]">
                        <div>استان: <strong>{selectedFeature.properties.province_name}</strong></div>
                        <div>
                          امتیاز ترکیبی:{" "}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatFaNumber(selectedFeature.properties.composite_score, 1)}
                          </strong>
                        </div>
                        <div>
                          وضعیت انتخاب:{" "}
                          <strong>
                            {SELECTION_STATUS_LABELS[selectedFeature.properties.selection_status || ""] ||
                              selectedFeature.properties.selection_status}
                          </strong>
                        </div>
                        <div>
                          وضعیت آب:{" "}
                          <strong>
                            {WATER_STATUS_LABELS[selectedFeature.properties.water_status || ""] ||
                              selectedFeature.properties.water_status}
                          </strong>
                        </div>
                        <Link
                          href={`/villages/${selectedFeature.properties.entity_id}`}
                          className="mt-2 inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 font-bold text-white hover:bg-teal-700"
                        >
                          باز کردن شناسنامه روستا <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-[var(--text-secondary)]">
                        <div className="flex items-center gap-2">
                          <SectorBadge sector={selectedFeature.properties.sector || "agriculture"} />
                          <span>{selectedFeature.properties.company_name}</span>
                        </div>
                        <div>روستا: <strong>{selectedFeature.properties.village_name}</strong></div>
                        <div>
                          پیشرفت فیزیکی:{" "}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatFaNumber(selectedFeature.properties.progress_pct, 1)}٪
                          </strong>
                        </div>
                        {selectedFeature.properties.budget_rial !== undefined && (
                          <div>بودجه مصوب: <strong>{formatRial(selectedFeature.properties.budget_rial)}</strong></div>
                        )}
                        <div className="space-y-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 text-[11px]">
                          <div className="font-bold text-[var(--text-primary)]">کاربران و مسئولان مرتبط:</div>
                          <div>مدیر پروژه: <strong>{selectedFeature.properties.manager_name || "—"}</strong></div>
                          <div>مجری میدانی: <strong>{selectedFeature.properties.executor_name || "—"}</strong></div>
                          <div>ناظر فنی: <strong>{selectedFeature.properties.supervisor_name || "—"}</strong></div>
                          <div>
                            کمربسته / راهبر روستا:{" "}
                            <strong>
                              {selectedFeature.properties.village_leads && selectedFeature.properties.village_leads.length > 0
                                ? selectedFeature.properties.village_leads.join("، ")
                                : "تعیین‌نشده"}
                            </strong>
                          </div>
                        </div>
                        <Link
                          href={`/projects/${selectedFeature.properties.entity_id}`}
                          className="mt-2 inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 font-bold text-white hover:bg-sky-700"
                        >
                          مشاهده پرونده و مسیر بررسی <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                ) : selectedZone ? (
                  <div className="animate-fade-up space-y-2">
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-sky-700 dark:text-sky-300">
                      <Compass className="h-4 w-4" />
                      پهنه استان {selectedZone.properties.province_name}
                    </div>
                    <div>تعداد روستاهای مجاز: <strong>{formatFaNumber(selectedZone.properties.villages_count)}</strong></div>
                    <div>تعداد پروژه‌ها: <strong>{formatFaNumber(selectedZone.properties.projects_count)}</strong></div>
                    <div>میانگین پیشرفت: <strong>{formatFaNumber(selectedZone.properties.avg_progress_pct, 1)}٪</strong></div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setProvinceId(String(selectedZone.properties.province_id))}
                        className="rounded-xl bg-sky-600 px-3 py-1.5 font-bold text-white hover:bg-sky-700"
                      >
                        فیلتر نقشه به این استان
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadReportExport("projects", "xlsx", {
                            province_id: String(selectedZone.properties.province_id),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        خروجی Excel استان
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1 text-[var(--text-secondary)]">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                      <MapPin className="h-4 w-4 text-emerald-600" />
                      راهنمای تعامل نقشه
                    </div>
                    <p>
                      روی هر روستا، پروژه یا پهنه استانی روی نقشه یا فهرست زیر کلیک کنید تا با حرکت روان نقشه، جزئیات کامل آن نمایش داده شود.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3">
                <div className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
                  پرش سریع روی پروژه‌های نقشه ({formatFaNumber(projectFeatures.length)})
                </div>
                <div className="space-y-2">
                  {projectFeatures.map((pf) => {
                    const key = pf.id || `project-${pf.properties.entity_id}`;
                    const active = focusFeatureId === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleFocusFeature(pf)}
                        className={`w-full rounded-xl border p-2.5 text-right text-xs transition ${
                          active
                            ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/40"
                            : "border-[var(--border-color)] bg-[var(--bg-surface)] hover:border-emerald-400"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold line-clamp-1">{pf.properties.title}</span>
                          <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            {formatFaNumber(pf.properties.progress_pct, 0)}٪
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                          {pf.properties.village_name} • {pf.properties.company_name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Analytics: Density & Regional Comparison */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="تحلیل تراکم مکانی و امتیاز میانگین استان‌ها" subtitle="بر اساس روستاها و پروژه‌های مجاز">
          <HorizontalBarChart
            unit="پروژه"
            data={density.map((d) => ({
              label: `${d.province_name} (${formatFaNumber(d.villages_count)} روستا • امتیاز ${formatFaNumber(
                d.avg_composite_score,
                1
              )})`,
              value: d.projects_count,
            }))}
          />
        </Card>

        <Card title="مقایسه منطقه‌ای دو استان" subtitle="مقایسه شاخص‌های جمعیتی، امتیاز روستاها و پیشرفت پروژه‌ها">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={provinceA}
                onChange={(e) => setProvinceA(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={provinceB}
                onChange={(e) => setProvinceB(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCompare}
                disabled={comparing}
                className="rounded-xl bg-sky-600 px-4 py-2 font-bold text-white hover:bg-sky-700"
              >
                {comparing ? "..." : "مقایسه"}
              </button>
            </div>

            {compareResult && (
              <div className="grid gap-4 sm:grid-cols-2">
                {[compareResult.province_a, compareResult.province_b].map((pm) => (
                  <div
                    key={pm.province_id}
                    className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs"
                  >
                    <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                      استان {pm.province_name}
                    </div>
                    <div>روستاها: {formatFaNumber(pm.villages_count)} (منتخب: {formatFaNumber(pm.selected_villages)})</div>
                    <div>میانگین امتیاز: {formatFaNumber(pm.avg_composite_score, 1)}</div>
                    <div>کل جمعیت روستایی: {formatFaNumber(pm.total_population)} نفر</div>
                    <div>تعداد پروژه‌ها: {formatFaNumber(pm.projects_count)}</div>
                    <div>میانگین پیشرفت: {formatFaNumber(pm.avg_project_progress, 1)}٪</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
