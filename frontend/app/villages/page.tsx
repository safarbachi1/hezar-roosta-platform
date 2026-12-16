"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  FolderPlus,
  Loader2,
  Plus,
  Printer,
  Scale,
  Search,
  Sliders,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fetchVillagesForDistrict } from "@/lib/geo";
import {
  buildVillageComparisonHtml,
  ComparisonRow,
  downloadRtlWordDoc,
  printRtlPdf,
} from "@/lib/document-export";
import {
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  WATER_STATUS_LABELS,
  formatFaNumber,
} from "@/lib/persian";
import { GeoDivision, Province, PublicVillage, ScoringCriterion, Sector, Village } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import {
  getWorkflowStageMeta,
  WorkflowPipelinePanel,
} from "@/components/villages/WorkflowPipelinePanel";
import { VillageWorkflowModal } from "@/components/villages/VillageWorkflowModal";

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
  const [workflowStageFilter, setWorkflowStageFilter] = useState("");
  const [minScoreFilter, setMinScoreFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [workflowCompanies, setWorkflowCompanies] = useState<Array<{ id: number; name: string; sector?: Sector }>>([]);
  const [workflowKamarbastehs, setWorkflowKamarbastehs] = useState<Array<{ id: number; name: string; email?: string }>>([]);
  const [workflowModalVillageId, setWorkflowModalVillageId] = useState<number | null>(null);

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
    food_processing_capacity: "60",
    market_access: "70",
    social_readiness: "80",
    primary_sector: "agriculture",
    selection_status: "candidate",
  });

  // Extensible criteria add form
  const [newCritLabel, setNewCritLabel] = useState("");
  const [newCritKey, setNewCritKey] = useState("");
  const [newCritWeight, setNewCritWeight] = useState("10");

  // Human vs AI Comparison Modal
  const [compareOpen, setCompareOpen] = useState(false);
  const [comparingAi, setComparingAi] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [compareData, setCompareData] = useState<{
    aiVillage: Record<string, unknown>;
    aiSummary: string;
    humanComposite: number;
    aiComposite: number;
    rows: ComparisonRow[];
  } | null>(null);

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
      if (workflowStageFilter) params.set("workflow_stage", workflowStageFilter);
      if (minScoreFilter) params.set("min_score", minScoreFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await apiFetch<Village[]>(`/villages?${params.toString()}`);
      setVillages(res.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت فهرست روستاها.");
    } finally {
      setLoading(false);
    }
  }, [provinceFilter, sectorFilter, statusFilter, workflowStageFilter, minScoreFilter, searchQuery]);

  const loadWorkflowSummary = useCallback(async () => {
    try {
      const res = await apiFetch<{
        stage_counts: Record<string, number>;
        companies: Array<{ id: number; name: string; sector?: Sector }>;
        kamarbastehs: Array<{ id: number; name: string; email?: string }>;
      }>("/villages/workflow/summary");
      setStageCounts(res.data.stage_counts || {});
      setWorkflowCompanies(res.data.companies || []);
      setWorkflowKamarbastehs(res.data.kamarbastehs || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadWorkflowSummary();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadWorkflowSummary]);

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
      const activeTotal = criteria.filter((c) => c.is_active).reduce((s, c) => s + Number(c.weight_pct || 0), 0);
      if (Math.abs(activeTotal - 100) > 0.5) {
        setError(`مجموع وزن شاخص‌های فعال باید ۱۰۰٪ باشد (مجموع فعلی: ${formatFaNumber(activeTotal)}٪).`);
        setSavingCriteria(false);
        return;
      }
      const res = await apiFetch<ScoringCriterion[]>("/villages/scoring-criteria", {
        method: "PUT",
        body: {
          criteria: criteria.map((c) => ({
            key: c.key,
            label: c.label,
            weight_pct: Number(c.weight_pct),
            formula_type: c.formula_type || "linear",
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

  function computeCompositePreview(v: {
    water_score: number;
    infrastructure_score: number;
    agriculture_capacity: number;
    livestock_capacity: number;
    fisheries_capacity: number;
    tourism_capacity: number;
    food_processing_capacity: number;
    market_access: number;
    social_readiness: number;
  }): number {
    const sectorMax = Math.max(
      v.agriculture_capacity,
      v.livestock_capacity,
      v.fisheries_capacity,
      v.tourism_capacity,
      v.food_processing_capacity
    );
    return Number(
      (
        v.water_score * 0.22 +
        sectorMax * 0.28 +
        v.infrastructure_score * 0.16 +
        v.market_access * 0.14 +
        v.social_readiness * 0.2
      ).toFixed(1)
    );
  }

  async function handleStartComparison(e: React.FormEvent) {
    e.preventDefault();
    setComparingAi(true);
    setError(null);
    const provName =
      officialProvinces.find((p) => String(p.id) === divProvId)?.name ||
      provinces.find((p) => String(p.id) === newVillage.province_id)?.name ||
      "ایران";
    const countyName = officialCounties.find((c) => String(c.id) === divCountyId)?.name || "";
    const districtName = officialDistricts.find((d) => String(d.id) === divDistrictId)?.name || "";

    let aiVil: Record<string, unknown> = {};
    let aiSum = "تحلیل مقایسه‌ای بر اساس شاخص‌های ثبت‌شده و الگوریتم ارزیابی هوشمند تولید شد.";
    try {
      const res = await apiFetch<{ source: string; village: Record<string, unknown>; ai_summary: string }>(
        "/public/villages/ai-profile",
        {
          method: "POST",
          body: {
            village_name: newVillage.name,
            province_name: provName,
            county_name: countyName || undefined,
            district_name: districtName || undefined,
          },
        }
      );
      aiVil = res.data?.village || {};
      if (res.data?.ai_summary) aiSum = res.data.ai_summary;
    } catch {
      // Fallback if request fails
    }

    const humanVals = {
      water_score: Number(newVillage.water_score || 0),
      infrastructure_score: Number(newVillage.infrastructure_score || 0),
      agriculture_capacity: Number(newVillage.agriculture_capacity || 0),
      livestock_capacity: Number(newVillage.livestock_capacity || 0),
      fisheries_capacity: Number(newVillage.fisheries_capacity || 0),
      tourism_capacity: Number(newVillage.tourism_capacity || 0),
      food_processing_capacity: Number(newVillage.food_processing_capacity || 0),
      market_access: Number(newVillage.market_access || 0),
      social_readiness: Number(newVillage.social_readiness || 0),
    };

    const aiVals = {
      water_score: Number(aiVil.water_score ?? humanVals.water_score),
      infrastructure_score: Number(aiVil.infrastructure_score ?? humanVals.infrastructure_score),
      agriculture_capacity: Number(aiVil.agriculture_capacity ?? humanVals.agriculture_capacity),
      livestock_capacity: Number(aiVil.livestock_capacity ?? humanVals.livestock_capacity),
      fisheries_capacity: Number(aiVil.fisheries_capacity ?? humanVals.fisheries_capacity),
      tourism_capacity: Number(aiVil.tourism_capacity ?? humanVals.tourism_capacity),
      food_processing_capacity: Number(aiVil.food_processing_capacity ?? humanVals.food_processing_capacity),
      market_access: Number(aiVil.market_access ?? humanVals.market_access),
      social_readiness: Number(aiVil.social_readiness ?? humanVals.social_readiness),
    };

    const rows: ComparisonRow[] = [
      { label: "منابع آب و پایداری اقلیم", human: humanVals.water_score, ai: aiVals.water_score },
      { label: "ظرفیت کشاورزی و باغبانی", human: humanVals.agriculture_capacity, ai: aiVals.agriculture_capacity },
      { label: "ظرفیت دامپروری و لبنیات", human: humanVals.livestock_capacity, ai: aiVals.livestock_capacity },
      { label: "ظرفیت شیلات و آبزی‌پروری", human: humanVals.fisheries_capacity, ai: aiVals.fisheries_capacity },
      { label: "ظرفیت گردشگری و بوم‌گردی", human: humanVals.tourism_capacity, ai: aiVals.tourism_capacity },
      { label: "ظرفیت صنایع غذایی و تبدیلی", human: humanVals.food_processing_capacity, ai: aiVals.food_processing_capacity },
      { label: "زیرساخت و راه دسترسی", human: humanVals.infrastructure_score, ai: aiVals.infrastructure_score },
      { label: "دسترسی به بازار", human: humanVals.market_access, ai: aiVals.market_access },
      { label: "آمادگی اجتماعی و راهبری", human: humanVals.social_readiness, ai: aiVals.social_readiness },
    ];

    setCompareData({
      aiVillage: aiVil,
      aiSummary: aiSum,
      humanComposite: computeCompositePreview(humanVals),
      aiComposite: computeCompositePreview(aiVals),
      rows,
    });
    setComparingAi(false);
    setCompareOpen(true);
  }

  async function finalizeCreateVillage(): Promise<Village | null> {
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<Village>("/villages", {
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
          environmental_limits: {
            food_processing_capacity: Number(newVillage.food_processing_capacity || 60),
          },
          classification: "public",
        },
      });
      setCompareOpen(false);
      setCreateOpen(false);
      setFeedback("شناسنامه روستای جدید ثبت و امتیاز ترکیبی آن محاسبه شد.");
      await loadVillages();
      return res.data;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت شناسنامه روستا.");
      return null;
    } finally {
      setCreating(false);
    }
  }

  function getComparisonHtml(): string {
    if (!compareData) return "";
    const provName =
      officialProvinces.find((p) => String(p.id) === divProvId)?.name ||
      provinces.find((p) => String(p.id) === newVillage.province_id)?.name ||
      "—";
    const countyName = officialCounties.find((c) => String(c.id) === divCountyId)?.name || "";
    return buildVillageComparisonHtml({
      villageName: newVillage.name,
      code: newVillage.code,
      provinceName: provName,
      countyName,
      lat: newVillage.lat,
      lng: newVillage.lng,
      population: newVillage.population,
      activeWorkforce: newVillage.active_workforce,
      primarySectorLabel: SECTOR_LABELS[newVillage.primary_sector] || newVillage.primary_sector,
      waterStatusLabel: WATER_STATUS_LABELS[newVillage.water_status] || newVillage.water_status,
      humanComposite: compareData.humanComposite,
      aiComposite: compareData.aiComposite,
      aiSummary: compareData.aiSummary,
      rows: compareData.rows,
      authorName: user?.name,
    });
  }

  async function handleSaveComparisonToDocuments() {
    if (!compareData) return;
    setSavingDoc(true);
    setError(null);
    try {
      await apiFetch("/documents", {
        method: "POST",
        body: {
          title: `گزارش ارزیابی مقایسه‌ای روستای ${newVillage.name} (${newVillage.code})`,
          doc_type: "village_comparison",
          format: "html_rtl",
          metadata_json: {
            human_composite: compareData.humanComposite,
            ai_composite: compareData.aiComposite,
            village_name: newVillage.name,
            code: newVillage.code,
          },
          content_html: getComparisonHtml(),
        },
      });
      setFeedback("گزارش ارزیابی مقایسه‌ای با موفقیت در منوی «مستندات و آرشیو» ذخیره شد.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ذخیره مستند.");
    } finally {
      setSavingDoc(false);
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

      <WorkflowPipelinePanel
        stageCounts={stageCounts}
        activeStageFilter={workflowStageFilter}
        onSelectStageFilter={setWorkflowStageFilter}
        villages={villages}
        companies={workflowCompanies}
        kamarbastehs={workflowKamarbastehs}
        onRefresh={async () => {
          await loadVillages();
          await loadWorkflowSummary();
        }}
        onNotify={(msg) => setFeedback(msg)}
        onError={(msg) => setError(msg)}
      />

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
                  <th className="py-3 px-3">مرحله چرخه‌کار</th>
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
                      <span
                        className={`inline-flex rounded-full bg-gradient-to-l ${getWorkflowStageMeta(v.workflow_stage).color} px-2.5 py-1 text-[10px] font-bold text-white`}
                      >
                        {getWorkflowStageMeta(v.workflow_stage).short}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={v.selection_status} />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWorkflowModalVillageId(v.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 font-bold text-white hover:bg-indigo-700"
                        >
                          <Sliders className="h-3 w-3" />
                          پرونده و امتیازدهی
                        </button>
                        <Link
                          href={`/villages/${v.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700"
                        >
                          شناسنامه
                          <ArrowLeft className="h-3 w-3" />
                        </Link>
                      </div>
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
        title="مدل وزن‌دهی و شاخص‌های امتیازدهی روستاها"
        subtitle="شاخص‌های حوزه‌های تخصصی قابل افزودن و ویرایش هستند؛ مجموع وزن شاخص‌های فعال باید ۱۰۰٪ باشد."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveCriteria} className="space-y-4 text-xs">
          {!canEditCriteria && (
            <AlertBox variant="info">
              ویرایش وزن شاخص‌ها صرفاً توسط مدیر کل یا هیئت‌مدیره هلدینگ مجاز است. شما در حالت مشاهده هستید.
            </AlertBox>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2">
            <span className="font-bold">
              مجموع وزن شاخص‌های فعال:{" "}
              <strong className={Math.abs(totalWeight - 100) <= 0.5 ? "text-emerald-600" : "text-rose-600"}>
                {formatFaNumber(totalWeight)}٪
              </strong>{" "}
              از ۱۰۰٪
            </span>
            {canEditCriteria && Math.abs(totalWeight - 100) > 0.5 && totalWeight > 0 && (
              <button
                type="button"
                onClick={() => {
                  const active = criteria.filter((c) => c.is_active);
                  const sum = active.reduce((s, c) => s + Number(c.weight_pct || 0), 0);
                  if (sum <= 0) return;
                  let running = 0;
                  const activeIdx = criteria.map((c, i) => (c.is_active ? i : -1)).filter((i) => i >= 0);
                  const next = criteria.map((c) => ({ ...c }));
                  activeIdx.forEach((idx, pos) => {
                    if (pos === activeIdx.length - 1) {
                      next[idx].weight_pct = Math.max(0, Number((100 - running).toFixed(1)));
                    } else {
                      const scaled = Number(((next[idx].weight_pct / sum) * 100).toFixed(1));
                      next[idx].weight_pct = scaled;
                      running += scaled;
                    }
                  });
                  setCriteria(next);
                }}
                className="rounded-lg bg-sky-600 px-2.5 py-1 font-bold text-white hover:bg-sky-700"
              >
                تنظیم خودکار به ۱۰۰٪
              </button>
            )}
          </div>

          <div className="max-h-72 space-y-2.5 overflow-y-auto pl-1">
            {criteria.map((c, idx) => (
              <div
                key={c.key}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                  c.is_active
                    ? "border-[var(--border-color)] bg-[var(--bg-canvas)]"
                    : "border-dashed border-[var(--border-color)] bg-[var(--bg-subtle)] opacity-60"
                }`}
              >
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEditCriteria}
                    checked={Boolean(c.is_active)}
                    onChange={(e) => {
                      const next = [...criteria];
                      next[idx] = { ...c, is_active: e.target.checked };
                      setCriteria(next);
                    }}
                    className="accent-emerald-600"
                  />
                  <div>
                    <div className="font-bold">{c.label}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      کلید: <span className="font-mono">{c.key}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    disabled={!canEditCriteria || !c.is_active}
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
                  {canEditCriteria &&
                    !["population_workforce", "water_soil", "sector_capacity", "infrastructure", "market_access", "social_readiness"].includes(
                      c.key
                    ) && (
                      <button
                        type="button"
                        onClick={() => setCriteria(criteria.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                        title="حذف شاخص"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>

          {canEditCriteria && (
            <div className="space-y-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3">
              <div className="font-bold">افزودن شاخص تخصصی جدید (گردشگری، دامپروری، صنایع غذایی، شیلات و...)</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ["food_processing", "صنایع غذایی و تبدیلی"],
                  ["tourism_capacity", "گردشگری و بوم‌گردی"],
                  ["livestock_capacity", "دامپروری و لبنیات"],
                  ["fisheries_capacity", "شیلات و آبزی‌پروری"],
                  ["agriculture_capacity", "کشاورزی و گلخانه"],
                ]
                  .filter(([k]) => !criteria.some((c) => c.key === k))
                  .map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setCriteria([
                          ...criteria,
                          {
                            id: Date.now(),
                            key: k,
                            label: lbl,
                            weight_pct: 10,
                            formula_type: "linear",
                            is_active: true,
                          } as ScoringCriterion,
                        ]);
                      }}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      + {lbl}
                    </button>
                  ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  value={newCritLabel}
                  onChange={(e) => setNewCritLabel(e.target.value)}
                  placeholder="نام شاخص دلخواه..."
                  className="sm:col-span-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={newCritKey}
                  onChange={(e) => setNewCritKey(e.target.value)}
                  placeholder="کلید (مثلاً eco_park)"
                  dir="ltr"
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono"
                />
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newCritWeight}
                    onChange={(e) => setNewCritWeight(e.target.value)}
                    dir="ltr"
                    className="w-16 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1.5 text-center font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCritLabel.trim()) return;
                      const key = (newCritKey.trim() || `custom_${Date.now()}`).replace(/\s+/g, "_").toLowerCase();
                      if (criteria.some((c) => c.key === key)) return;
                      setCriteria([
                        ...criteria,
                        {
                          id: Date.now(),
                          key,
                          label: newCritLabel.trim(),
                          weight_pct: Number(newCritWeight || 10),
                          formula_type: "linear",
                          is_active: true,
                        } as ScoringCriterion,
                      ]);
                      setNewCritLabel("");
                      setNewCritKey("");
                    }}
                    className="flex-1 rounded-xl bg-indigo-600 px-2.5 py-1.5 font-bold text-white hover:bg-indigo-700"
                  >
                    افزودن
                  </button>
                </div>
              </div>
            </div>
          )}

          {canEditCriteria && (
            <button
              type="submit"
              disabled={savingCriteria || Math.abs(totalWeight - 100) > 0.5}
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
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleStartComparison} className="space-y-3 text-xs">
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
                    const list = await fetchVillagesForDistrict(did);
                    setOfficialVillages(list);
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

          <div className="grid gap-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 sm:grid-cols-4">
            {[
              ["agriculture_capacity", "کشاورزی (۰-۱۰۰)"],
              ["livestock_capacity", "دامپروری (۰-۱۰۰)"],
              ["fisheries_capacity", "شیلات (۰-۱۰۰)"],
              ["tourism_capacity", "گردشگری (۰-۱۰۰)"],
              ["food_processing_capacity", "صنایع غذایی (۰-۱۰۰)"],
              ["infrastructure_score", "زیرساخت (۰-۱۰۰)"],
              ["market_access", "دسترسی بازار (۰-۱۰۰)"],
              ["social_readiness", "آمادگی اجتماعی (۰-۱۰۰)"],
            ].map(([field, lbl]) => (
              <div key={field}>
                <label className="mb-1 block text-[11px] font-semibold">{lbl}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newVillage[field as keyof typeof newVillage]}
                  onChange={(e) => setNewVillage({ ...newVillage, [field]: e.target.value })}
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={comparingAi || creating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-600 px-4 py-2.5 font-bold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50"
          >
            {comparingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />}
            تحلیل مقایسه‌ای هوش مصنوعی و ثبت امتیاز
          </button>
        </form>
      </Modal>

      {/* Human vs AI Comparison & Export Flow Modal */}
      <Modal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        title={`مقایسه ارزیابی انسانی و تحلیل هوش مصنوعی — روستای ${newVillage.name}`}
        subtitle="بررسی تطبیقی امتیازهای کمربسته/کارشناس در برابر تحلیل داده‌محور AI پیش از ثبت نهایی"
        maxWidth="max-w-3xl"
      >
        {compareData && (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  امتیاز ترکیبی انسانی (کمربسته / کارشناس)
                </div>
                <div className="mt-1 text-2xl font-black text-emerald-800 dark:text-emerald-200">
                  {formatFaNumber(compareData.humanComposite, 1)} <span className="text-xs font-normal">از ۱۰۰</span>
                </div>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  امتیاز پیشنهادی هوش مصنوعی (تحلیل داده)
                </div>
                <div className="mt-1 text-2xl font-black text-indigo-800 dark:text-indigo-200">
                  {formatFaNumber(compareData.aiComposite, 1)} <span className="text-xs font-normal">از ۱۰۰</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
              <div className="mb-2.5 font-extrabold">مقایسه شاخص به شاخص (انسانی در برابر AI)</div>
              <div className="max-h-60 space-y-2.5 overflow-y-auto pl-1">
                {compareData.rows.map((r) => (
                  <div key={r.label} className="space-y-1 rounded-xl bg-[var(--bg-surface)] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{r.label}</span>
                      <span className="text-[11px]">
                        انسانی: <strong className="text-emerald-600">{formatFaNumber(r.human)}</strong> • AI:{" "}
                        <strong className="text-indigo-600">{formatFaNumber(r.ai)}</strong>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, r.human)}%` }} />
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, r.ai)}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/20">
              <div className="mb-1 flex items-center gap-1.5 font-extrabold text-indigo-800 dark:text-indigo-200">
                <Sparkles className="h-4 w-4" />
                تحلیل و جمع‌بندی هوشمند
              </div>
              <p className="text-[11px] leading-6 text-indigo-950 dark:text-indigo-100">{compareData.aiSummary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-color)] pt-3">
              <button
                type="button"
                onClick={() => void finalizeCreateVillage()}
                disabled={creating}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                تأیید و ثبت نهایی شناسنامه
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = getComparisonHtml();
                  if (html) downloadRtlWordDoc(`village-${newVillage.code || "eval"}`, html);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5 font-bold text-sky-800 hover:bg-sky-100"
              >
                <FileText className="h-4 w-4" />
                خروجی Word فارسی
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = getComparisonHtml();
                  if (html) printRtlPdf(html);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 font-bold text-rose-800 hover:bg-rose-100"
              >
                <Printer className="h-4 w-4" />
                خروجی PDF فارسی
              </button>
              <button
                type="button"
                disabled={savingDoc}
                onClick={() => void handleSaveComparisonToDocuments()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2.5 font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
              >
                {savingDoc ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}
                ذخیره در مستندات
              </button>
            </div>
          </div>
        )}
      </Modal>

      <VillageWorkflowModal
        villageId={workflowModalVillageId}
        open={workflowModalVillageId !== null}
        onClose={() => setWorkflowModalVillageId(null)}
        companies={workflowCompanies}
        kamarbastehs={workflowKamarbastehs}
        onUpdated={async () => {
          await loadVillages();
          await loadWorkflowSummary();
        }}
        onNotify={(msg) => setFeedback(msg)}
        onError={(msg) => setError(msg)}
      />
    </AppShell>
  );
}
