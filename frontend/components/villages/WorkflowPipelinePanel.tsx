"use client";

import React, { useState } from "react";
import {
  Building2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wrench,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { formatFaNumber, SECTOR_LABELS } from "@/lib/persian";
import {
  CompanyIndicator,
  Sector,
  Village,
  VillageElementType,
} from "@/lib/types";
import { Modal } from "@/components/ui/Modal";

export const WORKFLOW_STAGES: Array<{
  key: string;
  label: string;
  short: string;
  actor: string;
  color: string;
}> = [
  {
    key: "provincial_nominated",
    label: "۱. انتخاب نماینده استانی",
    short: "ارسال به مرکز",
    actor: "نماینده استانی",
    color: "from-sky-500 to-blue-600",
  },
  {
    key: "assigned_to_kamarbasteh",
    label: "۲. ارجاع به کمربسته",
    short: "در دست کمربسته",
    actor: "مرکز / شرکت",
    color: "from-indigo-500 to-violet-600",
  },
  {
    key: "general_profile_submitted",
    label: "۳. شناسنامه عمومی + AI",
    short: "در انتظار تأیید شرکت",
    actor: "کمربسته + هوش مصنوعی",
    color: "from-amber-500 to-orange-600",
  },
  {
    key: "company_min_approved",
    label: "۴. تأیید حداقلیات شرکت",
    short: "آماده شناسنامه خاص",
    actor: "شرکت تخصصی",
    color: "from-teal-500 to-emerald-600",
  },
  {
    key: "special_profile_submitted",
    label: "۵. شناسنامه خاص (دانای روستا)",
    short: "ارسال به بالاسری",
    actor: "کمربسته + دانای روستا",
    color: "from-purple-500 to-fuchsia-600",
  },
  {
    key: "final_approved",
    label: "۶. تأیید نهایی بالاسری",
    short: "آماده عملیات",
    actor: "مدیران بالاسری",
    color: "from-emerald-500 to-green-600",
  },
  {
    key: "in_operations",
    label: "۷. عملیات و معرفی عناصر",
    short: "در حال اجرا",
    actor: "شرکت + کمربسته",
    color: "from-emerald-600 to-teal-700",
  },
];

export function getWorkflowStageMeta(stage?: string) {
  return (
    WORKFLOW_STAGES.find((s) => s.key === stage) ?? {
      key: stage || "provincial_nominated",
      label: stage === "rejected" ? "رد شده / بازنگری" : "۱. انتخاب نماینده استانی",
      short: stage === "rejected" ? "رد شده" : "ارسال به مرکز",
      actor: "سیستم",
      color: stage === "rejected" ? "from-rose-500 to-red-600" : "from-slate-500 to-slate-600",
    }
  );
}

interface WorkflowPipelinePanelProps {
  stageCounts: Record<string, number>;
  activeStageFilter: string;
  onSelectStageFilter: (stage: string) => void;
  villages: Village[];
  companies: Array<{ id: number; name: string; sector?: Sector }>;
  kamarbastehs: Array<{ id: number; name: string; email?: string }>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function WorkflowPipelinePanel({
  stageCounts,
  activeStageFilter,
  onSelectStageFilter,
  villages,
  companies,
  kamarbastehs,
  onRefresh,
  onNotify,
  onError,
}: WorkflowPipelinePanelProps) {
  // Provincial nomination modal
  const [nominateOpen, setNominateOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [targetCompanyId, setTargetCompanyId] = useState("");
  const [assignedKamarId, setAssignedKamarId] = useState("");
  const [nominating, setNominating] = useState(false);

  // Company indicators modal
  const [indicatorsOpen, setIndicatorsOpen] = useState(false);
  const [indicators, setIndicators] = useState<CompanyIndicator[]>([]);
  const [indCompanyId, setIndCompanyId] = useState("");
  const [indSector, setIndSector] = useState<Sector>("agriculture");
  const [indStage, setIndStage] = useState<"general" | "special">("general");
  const [newIndTitle, setNewIndTitle] = useState("");
  const [newIndCode, setNewIndCode] = useState("");
  const [newIndScore, setNewIndScore] = useState("20");
  const [savingInd, setSavingInd] = useState(false);

  // Configurable element types modal
  const [elementsOpen, setElementsOpen] = useState(false);
  const [elementTypes, setElementTypes] = useState<VillageElementType[]>([]);
  const [newElemTitle, setNewElemTitle] = useState("");
  const [newElemKey, setNewElemKey] = useState("");
  const [newElemUnit, setNewElemUnit] = useState("واحد");
  const [newElemSector, setNewElemSector] = useState<Sector>("agriculture");
  const [savingElem, setSavingElem] = useState(false);

  const loadIndicators = async (orgId = indCompanyId, sector = indSector, stage = indStage) => {
    try {
      const qs = new URLSearchParams();
      if (orgId) qs.set("organization_id", orgId);
      if (sector) qs.set("sector", sector);
      if (stage) qs.set("stage", stage);
      const res = await apiFetch<CompanyIndicator[]>(`/api/v1/villages/company-indicators?${qs.toString()}`);
      setIndicators(res.data || []);
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در دریافت شاخص‌های شرکت.");
    }
  };

  const loadElementTypes = async () => {
    try {
      const res = await apiFetch<VillageElementType[]>("/api/v1/villages/element-types");
      setElementTypes(res.data || []);
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در دریافت واحدهای قابل تعریف روستا.");
    }
  };

  const handleNominate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setNominating(true);
    try {
      await apiFetch("/api/v1/villages/nominate", {
        method: "POST",
        body: JSON.stringify({
          village_ids: selectedIds,
          target_company_id: targetCompanyId ? Number(targetCompanyId) : null,
          assigned_kamarbasteh_id: assignedKamarId ? Number(assignedKamarId) : null,
        }),
      });
      setNominateOpen(false);
      setSelectedIds([]);
      onNotify(`${formatFaNumber(selectedIds.length)} روستا توسط نماینده استانی به مرکز/کمربسته ارسال شد.`);
      await onRefresh();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در ارسال روستا به مرکز.");
    } finally {
      setNominating(false);
    }
  };

  const totalIndScore = indicators.reduce((s, item) => s + Number(item.max_score || 0), 0);

  const handleAddIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIndTitle.trim()) return;
    setSavingInd(true);
    try {
      await apiFetch("/api/v1/villages/company-indicators", {
        method: "POST",
        body: JSON.stringify({
          organization_id: indCompanyId ? Number(indCompanyId) : null,
          sector: indSector,
          stage: indStage,
          code: newIndCode.trim() || `ind_${Date.now()}`,
          title: newIndTitle.trim(),
          max_score: Number(newIndScore || 10),
          unit: "امتیاز",
          is_active: true,
        }),
      });
      setNewIndTitle("");
      setNewIndCode("");
      await loadIndicators();
      onNotify("شاخص جدید شرکت ثبت شد.");
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در ثبت شاخص.");
    } finally {
      setSavingInd(false);
    }
  };

  const handleDeleteIndicator = async (id: number) => {
    try {
      await apiFetch(`/api/v1/villages/company-indicators/${id}`, { method: "DELETE" });
      await loadIndicators();
      onNotify("شاخص حذف شد.");
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در حذف شاخص.");
    }
  };

  const handleAddElementType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newElemTitle.trim()) return;
    setSavingElem(true);
    try {
      await apiFetch("/api/v1/villages/element-types", {
        method: "POST",
        body: JSON.stringify({
          sector: newElemSector,
          key: newElemKey.trim() || `elem_${Date.now()}`,
          title: newElemTitle.trim(),
          unit_label: newElemUnit.trim() || "واحد",
          is_active: true,
        }),
      });
      setNewElemTitle("");
      setNewElemKey("");
      await loadElementTypes();
      onNotify("عنصر/واحد جدید به ساختار قابل تعریف روستا اضافه شد.");
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در افزودن نوع عنصر.");
    } finally {
      setSavingElem(false);
    }
  };

  const handleDeleteElementType = async (id: number) => {
    try {
      await apiFetch(`/api/v1/villages/element-types/${id}`, { method: "DELETE" });
      await loadElementTypes();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در حذف نوع عنصر.");
    }
  };

  return (
    <div className="space-y-4">
      {/* Interactive Visual 7-Stage Pipeline */}
      <div className="overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-l from-emerald-950 via-slate-900 to-teal-950 p-4 text-white shadow-lg sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              چرخه‌کار هوشمند پرونده روستا تا عملیات
            </div>
            <h2 className="mt-1.5 text-sm font-black sm:text-base">
              مسیر اجرایی از انتخاب نماینده استانی تا شناسنامه عمومی، شناسنامه خاص و معرفی عناصر روستا
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNominateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-sky-400"
            >
              <Send className="h-3.5 w-3.5" />
              ارسال روستا به مرکز (نماینده استانی)
            </button>
            <button
              type="button"
              onClick={() => {
                setIndicatorsOpen(true);
                void loadIndicators();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25"
            >
              <Building2 className="h-3.5 w-3.5" />
              شاخص‌های ۱۰۰ امتیازی شرکت‌ها
            </button>
            <button
              type="button"
              onClick={() => {
                setElementsOpen(true);
                void loadElementTypes();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <Wrench className="h-3.5 w-3.5" />
              عناصر قابل تعریف روستا
            </button>
          </div>
        </div>

        {/* Animated 7-Step Flow Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {WORKFLOW_STAGES.map((st, idx) => {
            const count = stageCounts[st.key] ?? 0;
            const active = activeStageFilter === st.key;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => onSelectStageFilter(active ? "" : st.key)}
                className={`group relative flex flex-col justify-between rounded-2xl border p-3 text-right transition-all duration-300 hover:-translate-y-0.5 ${
                  active
                    ? "border-amber-300 bg-white/20 shadow-[0_0_24px_rgba(251,191,36,0.25)]"
                    : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br ${st.color} text-[11px] font-black text-white shadow-sm`}
                  >
                    {formatFaNumber(idx + 1)}
                  </span>
                  <span className="rounded-full bg-black/30 px-2 py-0.5 text-xs font-black text-amber-300 tabular-nums">
                    {formatFaNumber(count)}
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-extrabold text-white">{st.short}</div>
                  <div className="mt-0.5 text-[10px] text-slate-300">{st.actor}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modal 1: Provincial Nomination */}
      <Modal
        open={nominateOpen}
        onClose={() => setNominateOpen(false)}
        title="انتخاب روستاها و ارسال به مرکز (نماینده استانی)"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleNominate} className="space-y-4 text-xs">
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sky-900">
            نماینده استانی روستاهای هدف استان را انتخاب کرده و برای بررسی و ارجاع به کمربسته به مرکز ارسال می‌کند.
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-700">شرکت تخصصی متولی (اختیاری)</label>
              <select
                value={targetCompanyId}
                onChange={(e) => setTargetCompanyId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="">تعیین در مرکز</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">ارجاع مستقیم به کمربسته (اختیاری)</label>
              <select
                value={assignedKamarId}
                onChange={(e) => setAssignedKamarId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="">ارسال به مرکز برای ارجاع</option>
                {kamarbastehs.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-2 block font-bold text-slate-700">
              انتخاب روستاها ({formatFaNumber(selectedIds.length)} مورد انتخاب شده)
            </label>
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {villages.map((v) => {
                const checked = selectedIds.includes(v.id);
                return (
                  <label
                    key={v.id}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 transition ${
                      checked ? "bg-emerald-50 ring-1 ring-emerald-400" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id)
                          )
                        }
                      />
                      <span className="font-bold text-slate-900">{v.name}</span>
                      <span className="text-slate-500">({v.province?.name})</span>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {getWorkflowStageMeta(v.workflow_stage).short}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={nominating || selectedIds.length === 0}
            className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700 disabled:opacity-50"
          >
            {nominating ? "در حال ارسال..." : "ثبت و ارسال روستاها به مرکز / کمربسته"}
          </button>
        </form>
      </Modal>

      {/* Modal 2: Company Indicators (Sum = 100) */}
      <Modal
        open={indicatorsOpen}
        onClose={() => setIndicatorsOpen(false)}
        title="تعریف شاخص‌های اختصاصی شرکت‌ها (مجموع ۱۰۰ امتیاز)"
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold text-slate-700">شرکت تخصصی</label>
              <select
                value={indCompanyId}
                onChange={(e) => {
                  setIndCompanyId(e.target.value);
                  void loadIndicators(e.target.value, indSector, indStage);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="">پیش‌فرض حوزه فعالیت</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">حوزه کاری</label>
              <select
                value={indSector}
                onChange={(e) => {
                  const s = e.target.value as Sector;
                  setIndSector(s);
                  void loadIndicators(indCompanyId, s, indStage);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {Object.entries(SECTOR_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">مرحله شناسنامه</label>
              <select
                value={indStage}
                onChange={(e) => {
                  const st = e.target.value as "general" | "special";
                  setIndStage(st);
                  void loadIndicators(indCompanyId, indSector, st);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="general">شناسنامه عمومی روستا</option>
                <option value="special">شناسنامه خاص روستا</option>
              </select>
            </div>
          </div>

          {/* 100-point Progress Bar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1.5 flex items-center justify-between font-bold">
              <span>مجموع سقف امتیاز شاخص‌های این مرحله:</span>
              <span className={totalIndScore === 100 ? "text-emerald-700" : "text-amber-700"}>
                {formatFaNumber(totalIndScore)} از ۱۰۰ امتیاز
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-500 ${
                  totalIndScore === 100 ? "bg-emerald-500" : totalIndScore > 100 ? "bg-rose-500" : "bg-amber-500"
                }`}
                style={{ width: `${Math.min(100, totalIndScore)}%` }}
              />
            </div>
          </div>

          <div className="max-h-60 space-y-2 overflow-y-auto">
            {indicators.map((ind) => (
              <div
                key={ind.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5"
              >
                <div>
                  <div className="font-bold text-slate-900">{ind.title}</div>
                  <div className="text-[11px] text-slate-500">
                    کد: {ind.code} • سقف امتیاز: {formatFaNumber(ind.max_score)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteIndicator(ind.id)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddIndicator} className="grid grid-cols-1 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="عنوان شاخص جدید..."
              value={newIndTitle}
              onChange={(e) => setNewIndTitle(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 sm:col-span-2"
            />
            <input
              type="number"
              min={1}
              max={100}
              required
              placeholder="سقف امتیاز"
              value={newIndScore}
              onChange={(e) => setNewIndScore(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2"
            />
            <button
              type="submit"
              disabled={savingInd}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              افزودن شاخص
            </button>
          </form>
        </div>
      </Modal>

      {/* Modal 3: Configurable Village Element Types */}
      <Modal
        open={elementsOpen}
        onClose={() => setElementsOpen(false)}
        title="مدیریت واحدها و عناصر قابل تعریف روستا (شغل، بوم‌گردی، گلخانه، ...)"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-teal-900">
            این واحدها در مرحله عملیات توسط کمربسته برای معرفی افراد، مشاغل و طرح‌های روستا جهت دریافت خدمت یا تسهیلات استفاده می‌شوند و به‌صورت پویا قابل کم و زیاد کردن هستند.
          </div>

          <div className="max-h-60 space-y-2 overflow-y-auto">
            {elementTypes.map((et) => (
              <div
                key={et.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5"
              >
                <div>
                  <div className="font-bold text-slate-900">{et.title}</div>
                  <div className="text-[11px] text-slate-500">
                    حوزه: {SECTOR_LABELS[et.sector]} • واحد شمارش: {et.unit_label}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteElementType(et.id)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddElementType} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="عنوان عنصر (مثلاً زنبورداری)"
              value={newElemTitle}
              onChange={(e) => setNewElemTitle(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 sm:col-span-2"
            />
            <select
              value={newElemSector}
              onChange={(e) => setNewElemSector(e.target.value as Sector)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2"
            >
              {Object.entries(SECTOR_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="واحد (نفر/واحد)"
              value={newElemUnit}
              onChange={(e) => setNewElemUnit(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2"
            />
            <input
              type="text"
              placeholder="کلید سیستمی (اختیاری)"
              value={newElemKey}
              onChange={(e) => setNewElemKey(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 sm:col-span-2"
            />
            <button
              type="submit"
              disabled={savingElem}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              افزودن به عناصر روستا
            </button>
          </form>
        </div>
      </Modal>
    </div>
  );
}
