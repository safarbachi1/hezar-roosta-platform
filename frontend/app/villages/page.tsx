"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Plus, Search, Sliders, Sparkles } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  WATER_STATUS_LABELS,
  formatFaNumber,
} from "@/lib/persian";
import { GeoDivision, Province, PublicVillage, ScoringCriterion, Village } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

export default function VillagesPage() {
  const { user, hasRole } = useAuth();
  const [villages, setVillages] = useState<Village[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [criteria, setCriteria] = useState<ScoringCriterion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [provinceFilter, setProvinceFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minScoreFilter, setMinScoreFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [savingCriteria, setSavingCriteria] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [officialProvinces, setOfficialProvinces] = useState<GeoDivision[]>([]);
  const [officialCounties, setOfficialCounties] = useState<GeoDivision[]>([]);
  const [officialDistricts, setOfficialDistricts] = useState<GeoDivision[]>([]);
  const [officialVillages, setOfficialVillages] = useState<GeoDivision[]>([]);
  const [divProvId, setDivProvId] = useState("");
  const [divCountyId, setDivCountyId] = useState("");
  const [divDistrictId, setDivDistrictId] = useState("");
  const [divVillageId, setDivVillageId] = useState("");
  const [aiEstimating, setAiEstimating] = useState(false);
  const [newVillage, setNewVillage] = useState({
    province_id: "",
    county_id: "",
    name: "",
    code: "",
    lat: "35.6892",
    lng: "51.3890",
    population: "1500",
    active_workforce: "700",
    water_status: "moderate",
    water_score: "70",
    infrastructure_score: "70",
    agriculture_capacity: "75",
    livestock_capacity: "60",
    fisheries_capacity: "20",
    tourism_capacity: "65",
    market_access: "70",
    social_readiness: "80",
    primary_sector: "agriculture",
    selection_status: "candidate",
  });

  const canManageVillage = hasRole([
    "holding_admin",
    "holding_exec",
    "provincial_rep",
    "company_ceo",
    "company_pm",
  ]);
  const canEditCriteria = hasRole(["holding_admin", "holding_exec"]);

  const loadVillages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("per_page", "50");
      if (provinceFilter) params.set("province_id", provinceFilter);
      if (sectorFilter) params.set("sector", sectorFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (minScoreFilter) params.set("min_score", minScoreFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await apiFetch<Village[]>(`/villages?${params.toString()}`);
      setVillages(res.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت فهرست روستاها.");
    } finally {
      setLoading(false);
    }
  }, [provinceFilter, sectorFilter, statusFilter, minScoreFilter, searchQuery]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<Province[]>("/iam/provinces"),
      apiFetch<ScoringCriterion[]>("/villages/scoring-criteria"),
      apiFetch<GeoDivision[]>("/geo/provinces").catch(() => ({ data: [] as GeoDivision[] })),
    ])
      .then(([provRes, critRes, offProvRes]) => {
        setProvinces(provRes.data || []);
        setCriteria(critRes.data || []);
        setOfficialProvinces(offProvRes.data || []);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadVillages();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadVillages]);

  async function handleSaveCriteria(e: React.FormEvent) {
    e.preventDefault();
    setSavingCriteria(true);
    setError(null);
    try {
      const res = await apiFetch<ScoringCriterion[]>("/villages/scoring-criteria", {
        method: "PUT",
        body: {
          criteria: criteria.map((c) => ({
            key: c.key,
            label: c.label,
            weight_pct: Number(c.weight_pct),
            formula_type: c.formula_type,
            is_active: c.is_active,
          })),
          recalculate_all: true,
        },
      });
      setCriteria(res.data || []);
      setCriteriaOpen(false);
      setFeedback(
        `ضرایب امتیازدهی ذخیره و امتیاز ${formatFaNumber(res.meta?.recalculated_villages || 0)} روستا بازمحاسبه شد.`
      );
      await loadVillages();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ذخیره معیارهای امتیازدهی.");
    } finally {
      setSavingCriteria(false);
    }
  }

  async function handleAiEstimateVillage(
    villageNameArg?: string,
    provNameArg?: string,
    countyNameArg?: string,
    districtNameArg?: string
  ) {
    const vName = villageNameArg ?? newVillage.name;
    if (!vName.trim()) return;
    setAiEstimating(true);
    try {
      const res = await apiFetch<{ source: string; village: PublicVillage; ai_summary: string }>(
        "/public/villages/ai-profile",
        {
          method: "POST",
          body: {
            village_name: vName.trim(),
            province_name: provNameArg || officialProvinces.find((p) => String(p.id) === divProvId)?.name,
            county_name: countyNameArg || officialCounties.find((c) => String(c.id) === divCountyId)?.name,
            district_name: districtNameArg || officialDistricts.find((d) => String(d.id) === divDistrictId)?.name,
          },
        }
      );
      const v = res.data?.village;
      if (v) {
        setNewVillage((prev) => ({
          ...prev,
          lat: v.lat ? String(v.lat) : prev.lat,
          lng: v.lng ? String(v.lng) : prev.lng,
          population: v.population ? String(v.population) : prev.population,
          active_workforce: v.active_workforce ? String(v.active_workforce) : prev.active_workforce,
          water_status: v.water_status || prev.water_status,
          water_score: v.water_score ? String(v.water_score) : prev.water_score,
          infrastructure_score: v.infrastructure_score ? String(v.infrastructure_score) : prev.infrastructure_score,
          agriculture_capacity: v.agriculture_capacity ? String(v.agriculture_capacity) : prev.agriculture_capacity,
          livestock_capacity: v.livestock_capacity ? String(v.livestock_capacity) : prev.livestock_capacity,
          fisheries_capacity: v.fisheries_capacity ? String(v.fisheries_capacity) : prev.fisheries_capacity,
          tourism_capacity: v.tourism_capacity ? String(v.tourism_capacity) : prev.tourism_capacity,
          market_access: v.market_access ? String(v.market_access) : prev.market_access,
          social_readiness: v.social_readiness ? String(v.social_readiness) : prev.social_readiness,
          primary_sector: v.primary_sector || prev.primary_sector,
        }));
      }
    } catch {
      // Ignore silent estimation failure
    } finally {
      setAiEstimating(false);
    }
  }

  async function handleCreateVillage(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await apiFetch("/villages", {
        method: "POST",
        body: {
          ...newVillage,
          province_id: Number(newVillage.province_id),
          county_id: newVillage.county_id ? Number(newVillage.county_id) : null,
          lat: Number(newVillage.lat),
          lng: Number(newVillage.lng),
          population: Number(newVillage.population),
          active_workforce: Number(newVillage.active_workforce),
          water_score: Number(newVillage.water_score),
          infrastructure_score: Number(newVillage.infrastructure_score),
          agriculture_capacity: Number(newVillage.agriculture_capacity),
          livestock_capacity: Number(newVillage.livestock_capacity),
          fisheries_capacity: Number(newVillage.fisheries_capacity),
          tourism_capacity: Number(newVillage.tourism_capacity),
          market_access: Number(newVillage.market_access),
          social_readiness: Number(newVillage.social_readiness),
          classification: "public",
        },
      });
      setCreateOpen(false);
      setFeedback("شناسنامه روستای جدید ثبت و امتیاز ترکیبی آن محاسبه شد.");
      await loadVillages();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت شناسنامه روستا.");
    } finally {
      setCreating(false);
    }
  }

  const totalWeight = criteria.filter((c) => c.is_active).reduce((sum, c) => sum + Number(c.weight_pct || 0), 0);

  return (
    <AppShell
      title="شناسایی، امتیازدهی و انتخاب روستاها"
      subtitle="مدیریت شناسنامه ظرفیت‌های روستاها، معیارهای قابل تنظیم و نظرات راهبران محلی"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCriteriaOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <Sliders className="h-4 w-4 text-sky-600" />
            معیارهای امتیازدهی
          </button>
          {canManageVillage && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              ثبت شناسنامه روستا
            </button>
          )}
        </div>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="نام یا کد روستا..."
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2 pr-9 pl-3 text-xs"
            />
          </div>
          <select
            value={provinceFilter}
            onChange={(e) => setProvinceFilter(e.target.value)}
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
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه بخش‌های غالب</option>
            {Object.entries(SECTOR_LABELS)
              .filter(([k]) => k !== "holding")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه وضعیت‌های انتخاب</option>
            {Object.entries(SELECTION_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={100}
            value={minScoreFilter}
            onChange={(e) => setMinScoreFilter(e.target.value)}
            placeholder="حداقل امتیاز (۰ تا ۱۰۰)"
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          />
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-3 px-3">کد</th>
                  <th className="py-3 px-3">نام روستا</th>
                  <th className="py-3 px-3">استان</th>
                  <th className="py-3 px-3">جمعیت / نیروی فعال</th>
                  <th className="py-3 px-3">وضعیت آب</th>
                  <th className="py-3 px-3">بخش غالب</th>
                  <th className="py-3 px-3">امتیاز ترکیبی</th>
                  <th className="py-3 px-3">وضعیت انتخاب</th>
                  <th className="py-3 px-3">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {villages.map((v) => (
                  <tr key={v.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="py-3 px-3 font-mono text-[11px]">{v.code}</td>
                    <td className="py-3 px-3 font-bold text-[var(--text-primary)]">{v.name}</td>
                    <td className="py-3 px-3">{v.province?.name}</td>
                    <td className="py-3 px-3">
                      {formatFaNumber(v.population)} / {formatFaNumber(v.active_workforce)}
                    </td>
                    <td className="py-3 px-3">{WATER_STATUS_LABELS[v.water_status] || v.water_status}</td>
                    <td className="py-3 px-3">
                      <SectorBadge sector={v.primary_sector} />
                    </td>
                    <td className="py-3 px-3 font-extrabold text-emerald-700 dark:text-emerald-400">
                      {formatFaNumber(v.composite_score, 1)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={v.selection_status} />
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        href={`/villages/${v.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700"
                      >
                        شناسنامه
                        <ArrowLeft className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {villages.length === 0 && (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">روستایی یافت نشد.</p>
            )}
          </div>
        </Card>
      )}

      {/* Scoring Criteria Modal */}
      <Modal
        open={criteriaOpen}
        onClose={() => setCriteriaOpen(false)}
        title="مدل وزن‌دهی و امتیازدهی انتخاب روستاها"
        subtitle={`مجموع وزن شاخص‌های فعال فعلی: ${formatFaNumber(totalWeight)}٪`}
      >
        <form onSubmit={handleSaveCriteria} className="space-y-4 text-xs">
          {!canEditCriteria && (
            <AlertBox variant="info">
              ویرایش وزن شاخص‌ها صرفاً توسط مدیر کل یا هیئت‌مدیره هلدینگ مجاز است. شما در حالت مشاهده هستید.
            </AlertBox>
          )}
          <div className="space-y-3">
            {criteria.map((c, idx) => (
              <div
                key={c.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3"
              >
                <div className="flex-1">
                  <div className="font-bold">{c.label}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    کلید: <span className="font-mono">{c.key}</span> • فرمول: {c.formula_type}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEditCriteria}
                    value={c.weight_pct}
                    onChange={(e) => {
                      const next = [...criteria];
                      next[idx] = { ...c, weight_pct: Number(e.target.value) };
                      setCriteria(next);
                    }}
                    dir="ltr"
                    className="w-20 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-center font-mono font-bold"
                  />
                  <span>٪</span>
                </div>
              </div>
            ))}
          </div>
          {canEditCriteria && (
            <button
              type="submit"
              disabled={savingCriteria}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingCriteria && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره وزن‌ها و بازمحاسبه امتیاز کل روستاها
            </button>
          )}
        </form>
      </Modal>

      {/* Create Village Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="ثبت شناسنامه روستای جدید"
        subtitle="تمام امتیازهای ظرفیت در مقیاس ۰ تا ۱۰۰ وارد می‌شوند."
      >
        <form onSubmit={handleCreateVillage} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">۱. استان (تقسیمات کشوری ۱۴۰۴) *</label>
              <select
                required
                value={divProvId || newVillage.province_id}
                onChange={async (e) => {
                  const offId = e.target.value;
                  setDivProvId(offId);
                  setDivCountyId("");
                  setDivDistrictId("");
                  setDivVillageId("");
                  setOfficialCounties([]);
                  setOfficialDistricts([]);
                  setOfficialVillages([]);

                  const offProv = officialProvinces.find((p) => String(p.id) === offId);
                  const matchedProv =
                    provinces.find((p) => offProv && p.name === offProv.name) ||
                    provinces.find((p) => String(p.id) === offId);

                  setNewVillage((prev) => ({
                    ...prev,
                    province_id: matchedProv ? String(matchedProv.id) : offId,
                    county_id: "",
                    lat: matchedProv?.center_lat ? String(matchedProv.center_lat) : prev.lat,
                    lng: matchedProv?.center_lng ? String(matchedProv.center_lng) : prev.lng,
                  }));

                  if (offId && officialProvinces.length > 0) {
                    try {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${offId}/children?types=2&per_page=100`);
                      setOfficialCounties(res.data || []);
                    } catch {
                      setOfficialCounties([]);
                    }
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">انتخاب استان...</option>
                {(officialProvinces.length > 0 ? officialProvinces : provinces).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">۲. شهرستان</label>
              <select
                value={divCountyId}
                disabled={!divProvId && !newVillage.province_id}
                onChange={async (e) => {
                  const cid = e.target.value;
                  setDivCountyId(cid);
                  setDivDistrictId("");
                  setDivVillageId("");
                  setOfficialDistricts([]);
                  setOfficialVillages([]);
                  const countyObj = officialCounties.find((c) => String(c.id) === cid);
                  const matchedProv = provinces.find((p) => String(p.id) === newVillage.province_id);
                  const matchedCounty = matchedProv?.counties?.find((c) => c.name === countyObj?.name);
                  setNewVillage((prev) => ({
                    ...prev,
                    county_id: matchedCounty ? String(matchedCounty.id) : "",
                  }));
                  if (cid) {
                    try {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${cid}/children?types=3&per_page=100`);
                      setOfficialDistricts(res.data || []);
                    } catch {
                      setOfficialDistricts([]);
                    }
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 disabled:opacity-50"
              >
                <option value="">انتخاب شهرستان...</option>
                {officialCounties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">۳. بخش</label>
              <select
                value={divDistrictId}
                disabled={!divCountyId}
                onChange={async (e) => {
                  const did = e.target.value;
                  setDivDistrictId(did);
                  setDivVillageId("");
                  setOfficialVillages([]);
                  if (did) {
                    try {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${did}/children?types=4,5,6&per_page=200`);
                      setOfficialVillages(res.data || []);
                    } catch {
                      setOfficialVillages([]);
                    }
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 disabled:opacity-50"
              >
                <option value="">انتخاب بخش...</option>
                {officialDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">۴. انتخاب روستا از تقسیمات رسمی</label>
              <select
                value={divVillageId}
                disabled={!divDistrictId}
                onChange={(e) => {
                  const vid = e.target.value;
                  setDivVillageId(vid);
                  const vObj = officialVillages.find((v) => String(v.id) === vid);
                  if (vObj) {
                    const cleanCode = `VIL-${(vObj.code || String(vObj.id)).slice(-6)}`;
                    setNewVillage((prev) => ({
                      ...prev,
                      name: vObj.name,
                      code: prev.code || cleanCode,
                    }));
                    void handleAiEstimateVillage(vObj.name);
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 disabled:opacity-50"
              >
                <option value="">انتخاب روستا / آبادی...</option>
                {officialVillages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-semibold">نام روستا *</label>
                <button
                  type="button"
                  disabled={!newVillage.name.trim() || aiEstimating}
                  onClick={() => void handleAiEstimateVillage()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline disabled:opacity-40"
                >
                  {aiEstimating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                  تکمیل هوشمند با AI
                </button>
              </div>
              <input
                required
                type="text"
                value={newVillage.name}
                onChange={(e) => setNewVillage({ ...newVillage, name: e.target.value })}
                placeholder="نام روستا..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">کد یکتا *</label>
              <input
                required
                type="text"
                value={newVillage.code}
                onChange={(e) => setNewVillage({ ...newVillage, code: e.target.value })}
                placeholder="VIL-NEW-01"
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-semibold">عرض جغرافیایی</label>
              <input
                required
                type="number"
                step="0.0001"
                value={newVillage.lat}
                onChange={(e) => setNewVillage({ ...newVillage, lat: e.target.value })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">طول جغرافیایی</label>
              <input
                required
                type="number"
                step="0.0001"
                value={newVillage.lng}
                onChange={(e) => setNewVillage({ ...newVillage, lng: e.target.value })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">جمعیت</label>
              <input
                required
                type="number"
                min={1}
                value={newVillage.population}
                onChange={(e) => setNewVillage({ ...newVillage, population: e.target.value })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">نیروی کار فعال</label>
              <input
                required
                type="number"
                min={0}
                value={newVillage.active_workforce}
                onChange={(e) => setNewVillage({ ...newVillage, active_workforce: e.target.value })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">وضعیت منابع آب</label>
              <select
                value={newVillage.water_status}
                onChange={(e) => setNewVillage({ ...newVillage, water_status: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="abundant">فراوان</option>
                <option value="moderate">متوسط</option>
                <option value="scarce">کم‌آب</option>
                <option value="critical">بحرانی</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">بخش اقتصادی غالب</label>
              <select
                value={newVillage.primary_sector}
                onChange={(e) => setNewVillage({ ...newVillage, primary_sector: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="agriculture">کشاورزی</option>
                <option value="livestock">دامپروری</option>
                <option value="fisheries">شیلات</option>
                <option value="tourism">گردشگری</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">امتیاز آب (۰-۱۰۰)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={newVillage.water_score}
                onChange={(e) => setNewVillage({ ...newVillage, water_score: e.target.value })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {creating && <Loader2 className="h-4 w-4 animate-spin" />}
            ثبت شناسنامه و محاسبه امتیاز
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
