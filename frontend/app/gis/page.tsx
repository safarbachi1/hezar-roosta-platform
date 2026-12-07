"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Layers, Loader2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PROJECT_STATUS_LABELS, SECTOR_LABELS, formatFaNumber } from "@/lib/persian";
import {
  GeoFeatureCollection,
  GisDensityRow,
  GisProvinceCompare,
  Organization,
  Province,
} from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { HorizontalBarChart } from "@/components/ui/Charts";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs">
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

  // Layer toggles
  const [showVillages, setShowVillages] = useState(true);
  const [showActiveProjects, setShowActiveProjects] = useState(true);
  const [showCompletedProjects, setShowCompletedProjects] = useState(true);
  const [heatmapMode, setHeatmapMode] = useState(false);
  const [colorByCompany, setColorByCompany] = useState(false);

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

  return (
    <AppShell
      title="نقشه جامع و چندلایه GIS ایران"
      subtitle="پراکندگی روستاها، پروژه‌های فعال/تکمیل‌شده، هیت‌مپ پیشرفت و تحلیل مقایسه‌ای استان‌ها"
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}

      <Card
        title="کنترل لایه‌ها و فیلترهای مکانی"
        action={
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <Layers className="h-3.5 w-3.5" />
            {formatFaNumber(filteredFeatures.length)} عارضه مکانی فعال
          </span>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-xs">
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
              نمای تراکم و هیت‌مپ پیشرفت
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={colorByCompany}
                onChange={(e) => setColorByCompany(e.target.checked)}
                className="accent-violet-600"
              />
              پراکندگی فعالیت شرکت‌های تابعه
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

          {loading ? (
            <div className="flex h-[520px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            </div>
          ) : (
            <IranMap
              features={filteredFeatures}
              heightClass="h-[520px]"
              showVillages={showVillages}
              showActiveProjects={showActiveProjects}
              showCompletedProjects={showCompletedProjects}
              heatmapMode={heatmapMode}
              colorByCompany={colorByCompany}
            />
          )}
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
