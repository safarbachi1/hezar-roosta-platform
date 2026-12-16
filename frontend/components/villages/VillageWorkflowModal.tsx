"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { formatFaNumber, SECTOR_LABELS } from "@/lib/persian";
import {
  CompanyIndicator,
  Sector,
  Village,
  VillageElement,
  VillageElementType,
  VillageIndicatorScoreRow,
  VillageProfile,
} from "@/lib/types";
import { Modal } from "@/components/ui/Modal";
import { getWorkflowStageMeta, WORKFLOW_STAGES } from "./WorkflowPipelinePanel";

interface DossierPayload {
  village: Village;
  general_indicators: CompanyIndicator[];
  special_indicators: CompanyIndicator[];
  general_profile: VillageProfile | null;
  special_profile: VillageProfile | null;
  elements: VillageElement[];
  element_types: VillageElementType[];
}

interface VillageWorkflowModalProps {
  villageId: number | null;
  open: boolean;
  onClose: () => void;
  companies: Array<{ id: number; name: string; sector?: Sector }>;
  kamarbastehs: Array<{ id: number; name: string; email?: string }>;
  onUpdated: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const SUPPORT_TYPE_LABELS: Record<string, string> = {
  facility: "تسهیلات مالی",
  service: "خدمات تخصصی و فنی",
  grant: "کمک بلاعوض",
  training: "آموزش و توانمندسازی",
  equipment: "تجهیزات و نهاده",
};

const ELEMENT_STATUS_LABELS: Record<string, string> = {
  introduced: "معرفی‌شده توسط کمربسته",
  under_review: "در حال بررسی شرکت",
  approved: "تأییدشده",
  funded: "تسهیلات تخصیص‌یافته",
  active: "فعال و عملیاتی",
  rejected: "ردشده",
};

export function VillageWorkflowModal({
  villageId,
  open,
  onClose,
  companies,
  kamarbastehs,
  onUpdated,
  onNotify,
  onError,
}: VillageWorkflowModalProps) {
  const [loading, setLoading] = useState(false);
  const [dossier, setDossier] = useState<DossierPayload | null>(null);
  const [activeTab, setActiveTab] = useState<"flow" | "general" | "special" | "elements">("flow");

  // Assignment
  const [assignKamarId, setAssignKamarId] = useState("");
  const [assignCompanyId, setAssignCompanyId] = useState("");
  const [assigning, setAssigning] = useState(false);

  // Scoring states (General & Special)
  const [generalScores, setGeneralScores] = useState<Record<number, number>>({});
  const [generalAiScores, setGeneralAiScores] = useState<Record<number, number>>({});
  const [generalAiSummary, setGeneralAiSummary] = useState("");
  const [generalAiTotal, setGeneralAiTotal] = useState<number | null>(null);
  const [generalDetails, setGeneralDetails] = useState({
    has_ecotourism: true,
    has_greenhouse: true,
    has_livestock: false,
    has_fisheries: false,
    field_notes: "",
  });

  const [specialScores, setSpecialScores] = useState<Record<number, number>>({});
  const [specialAiScores, setSpecialAiScores] = useState<Record<number, number>>({});
  const [specialAiSummary, setSpecialAiSummary] = useState("");
  const [specialAiTotal, setSpecialAiTotal] = useState<number | null>(null);
  const [expertName, setExpertName] = useState("");
  const [expertRole, setExpertRole] = useState("متخصص و دانای محلی روستا");
  const [specialDetails, setSpecialDetails] = useState({
    ecotourism_count: 2,
    greenhouse_count: 3,
    livestock_count: 0,
    fisheries_count: 0,
    estimated_jobs: 20,
    water_source_type: "چشمه و قنات",
  });

  const [aiRunning, setAiRunning] = useState(false);
  const [submittingProfile, setSubmittingProfile] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);

  // Village Elements (Operations)
  const [elemTypeId, setElemTypeId] = useState("");
  const [elemTitle, setElemTitle] = useState("");
  const [elemBeneficiary, setElemBeneficiary] = useState("");
  const [elemNationalCode, setElemNationalCode] = useState("");
  const [elemPhone, setElemPhone] = useState("");
  const [elemSupportType, setElemSupportType] = useState("facility");
  const [elemAmount, setElemAmount] = useState("500000000");
  const [elemQty, setElemQty] = useState("1");
  const [elemNotes, setElemNotes] = useState("");
  const [savingElem, setSavingElem] = useState(false);

  const loadDossier = useCallback(async () => {
    if (!villageId) return;
    setLoading(true);
    try {
      const res = await apiFetch<DossierPayload>(`/api/v1/villages/${villageId}/dossier`);
      const d = res.data;
      setDossier(d);
      setAssignKamarId(d.village.assigned_kamarbasteh_id ? String(d.village.assigned_kamarbasteh_id) : "");
      setAssignCompanyId(d.village.target_company_id ? String(d.village.target_company_id) : "");

      // Init general scores
      const gMap: Record<number, number> = {};
      const gAiMap: Record<number, number> = {};
      const existingG = d.general_profile?.indicator_scores || [];
      d.general_indicators.forEach((ind) => {
        const found = existingG.find((r) => r.indicator_id === ind.id);
        gMap[ind.id] = found ? Number(found.human_score) : Math.round(ind.max_score * 0.7);
        if (found?.ai_score !== undefined) gAiMap[ind.id] = Number(found.ai_score);
      });
      setGeneralScores(gMap);
      setGeneralAiScores(gAiMap);
      setGeneralAiSummary(d.general_profile?.ai_summary || "");
      setGeneralAiTotal(d.general_profile?.ai_total_score ?? null);
      if (d.general_profile?.details_json) {
        const dj = d.general_profile.details_json;
        setGeneralDetails({
          has_ecotourism: Boolean(dj.has_ecotourism),
          has_greenhouse: Boolean(dj.has_greenhouse),
          has_livestock: Boolean(dj.has_livestock),
          has_fisheries: Boolean(dj.has_fisheries),
          field_notes: String(dj.field_notes || ""),
        });
      }

      // Init special scores
      const sMap: Record<number, number> = {};
      const sAiMap: Record<number, number> = {};
      const existingS = d.special_profile?.indicator_scores || [];
      d.special_indicators.forEach((ind) => {
        const found = existingS.find((r) => r.indicator_id === ind.id);
        sMap[ind.id] = found ? Number(found.human_score) : Math.round(ind.max_score * 0.75);
        if (found?.ai_score !== undefined) sAiMap[ind.id] = Number(found.ai_score);
      });
      setSpecialScores(sMap);
      setSpecialAiScores(sAiMap);
      setSpecialAiSummary(d.special_profile?.ai_summary || "");
      setSpecialAiTotal(d.special_profile?.ai_total_score ?? null);
      setExpertName(d.special_profile?.village_expert_name || "");
      setExpertRole(d.special_profile?.village_expert_role || "متخصص و دانای محلی روستا");
      if (d.special_profile?.details_json) {
        const sdj = d.special_profile.details_json;
        setSpecialDetails({
          ecotourism_count: Number(sdj.ecotourism_count || 0),
          greenhouse_count: Number(sdj.greenhouse_count || 0),
          livestock_count: Number(sdj.livestock_count || 0),
          fisheries_count: Number(sdj.fisheries_count || 0),
          estimated_jobs: Number(sdj.estimated_jobs || 15),
          water_source_type: String(sdj.water_source_type || "چشمه و قنات"),
        });
      }

      if (d.element_types.length > 0 && !elemTypeId) {
        setElemTypeId(String(d.element_types[0].id));
      }
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در بارگذاری پرونده روستا.");
    } finally {
      setLoading(false);
    }
  }, [villageId, elemTypeId, onError]);

  useEffect(() => {
    if (!open || !villageId) return;
    const timer = window.setTimeout(() => {
      void loadDossier();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, villageId, loadDossier]);

  if (!open || !villageId) return null;

  const village = dossier?.village;
  const currentStageIdx = WORKFLOW_STAGES.findIndex((s) => s.key === village?.workflow_stage);

  const generalHumanTotal = (dossier?.general_indicators || []).reduce(
    (sum, ind) => sum + Number(generalScores[ind.id] ?? 0),
    0
  );
  const specialHumanTotal = (dossier?.special_indicators || []).reduce(
    (sum, ind) => sum + Number(specialScores[ind.id] ?? 0),
    0
  );

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignKamarId) return;
    setAssigning(true);
    try {
      await apiFetch(`/api/v1/villages/${villageId}/assign-kamarbasteh`, {
        method: "POST",
        body: JSON.stringify({
          assigned_kamarbasteh_id: Number(assignKamarId),
          target_company_id: assignCompanyId ? Number(assignCompanyId) : null,
        }),
      });
      onNotify("پرونده روستا به کمربسته و شرکت تخصصی ارجاع داده شد.");
      await loadDossier();
      await onUpdated();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در ارجاع پرونده.");
    } finally {
      setAssigning(false);
    }
  };

  const handleRunAiScore = async (profileType: "general" | "special") => {
    setAiRunning(true);
    try {
      const scoresPayload = profileType === "general" ? generalScores : specialScores;
      const res = await apiFetch<{
        ai_total_score: number;
        ai_summary: string;
        indicator_analysis: Array<{ indicator_id: number; ai_score: number }>;
      }>(`/api/v1/villages/${villageId}/profiles/ai-score`, {
        method: "POST",
        body: JSON.stringify({
          profile_type: profileType,
          human_scores: scoresPayload,
        }),
      });

      const aiMap: Record<number, number> = {};
      (res.data.indicator_analysis || []).forEach((row) => {
        aiMap[row.indicator_id] = row.ai_score;
      });

      if (profileType === "general") {
        setGeneralAiScores(aiMap);
        setGeneralAiTotal(res.data.ai_total_score);
        setGeneralAiSummary(res.data.ai_summary);
      } else {
        setSpecialAiScores(aiMap);
        setSpecialAiTotal(res.data.ai_total_score);
        setSpecialAiSummary(res.data.ai_summary);
      }
      onNotify("ارزیابی هوشمند AI بر اساس شاخص‌های شرکت تکمیل شد.");
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در اجرای ارزیابی هوشمند.");
    } finally {
      setAiRunning(false);
    }
  };

  const handleSubmitProfile = async (profileType: "general" | "special") => {
    if (!dossier) return;
    setSubmittingProfile(true);
    try {
      const indicators = profileType === "general" ? dossier.general_indicators : dossier.special_indicators;
      const scoresMap = profileType === "general" ? generalScores : specialScores;
      const aiMap = profileType === "general" ? generalAiScores : specialAiScores;

      const rows: VillageIndicatorScoreRow[] = indicators.map((ind) => ({
        indicator_id: ind.id,
        code: ind.code,
        title: ind.title,
        max_score: ind.max_score,
        human_score: Number(scoresMap[ind.id] ?? 0),
        ai_score: aiMap[ind.id],
      }));

      await apiFetch(`/api/v1/villages/${villageId}/profiles`, {
        method: "POST",
        body: JSON.stringify({
          profile_type: profileType,
          village_expert_name: profileType === "special" ? expertName : null,
          village_expert_role: profileType === "special" ? expertRole : null,
          indicator_scores: rows,
          details_json: profileType === "general" ? generalDetails : specialDetails,
          ai_total_score: profileType === "general" ? generalAiTotal : specialAiTotal,
          ai_summary: profileType === "general" ? generalAiSummary : specialAiSummary,
        }),
      });

      onNotify(
        profileType === "general"
          ? "شناسنامه عمومی و امتیاز کمربسته ثبت و برای شرکت ارسال شد."
          : "شناسنامه خاص با مشارکت دانای روستا ثبت و برای تأیید نهایی بالاسری ارسال شد."
      );
      await loadDossier();
      await onUpdated();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در ثبت شناسنامه.");
    } finally {
      setSubmittingProfile(false);
    }
  };

  const handleReviewDecision = async (
    decision: "approve_minimum" | "request_revision" | "final_approve" | "enter_operations" | "reject"
  ) => {
    setReviewing(true);
    try {
      await apiFetch(`/api/v1/villages/${villageId}/workflow/review`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          review_note: reviewNote,
        }),
      });
      setReviewNote("");
      onNotify("وضعیت چرخه‌کار پرونده روستا با موفقیت به‌روزرسانی شد.");
      await loadDossier();
      await onUpdated();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در ثبت تصمیم بررسی.");
    } finally {
      setReviewing(false);
    }
  };

  const handleIntroduceElement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elemTypeId || !elemTitle.trim()) return;
    setSavingElem(true);
    try {
      await apiFetch(`/api/v1/villages/${villageId}/elements`, {
        method: "POST",
        body: JSON.stringify({
          element_type_id: Number(elemTypeId),
          title: elemTitle.trim(),
          beneficiary_name: elemBeneficiary.trim() || null,
          beneficiary_national_code: elemNationalCode.trim() || null,
          beneficiary_phone: elemPhone.trim() || null,
          support_type: elemSupportType,
          requested_amount: Number(elemAmount || 0),
          quantity: Number(elemQty || 1),
          notes: elemNotes.trim() || null,
        }),
      });
      setElemTitle("");
      setElemBeneficiary("");
      setElemNationalCode("");
      setElemPhone("");
      setElemNotes("");
      onNotify("عنصر/فرد جدید توسط کمربسته برای دریافت خدمت یا تسهیلات معرفی شد.");
      await loadDossier();
      await onUpdated();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در معرفی عنصر روستا.");
    } finally {
      setSavingElem(false);
    }
  };

  const handleUpdateElementStatus = async (elementId: number, status: string, approvedAmount?: number) => {
    try {
      await apiFetch(`/api/v1/village-elements/${elementId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          approved_amount: approvedAmount,
        }),
      });
      onNotify("وضعیت عنصر معرفی‌شده به‌روزرسانی شد.");
      await loadDossier();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "خطا در به‌روزرسانی وضعیت عنصر.");
    }
  };

  const specialUnlocked = [
    "company_min_approved",
    "special_profile_submitted",
    "final_approved",
    "in_operations",
  ].includes(village?.workflow_stage || "");

  const operationsUnlocked = ["final_approved", "in_operations"].includes(village?.workflow_stage || "");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={village ? `پرونده جامع و چرخه‌کار روستای ${village.name}` : "پرونده جامع روستا"}
      maxWidth="max-w-5xl"
    >
      {loading || !dossier || !village ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-500">
          <Loader2 className="ml-2 h-5 w-5 animate-spin text-emerald-600" />
          در حال بارگذاری پرونده و شاخص‌های شرکت...
        </div>
      ) : (
        <div className="space-y-5 text-xs">
          {/* Animated 7-Step Visual Flow Header */}
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  {village.province?.name} • {village.county?.name || "بخش مرکزی"}
                </span>
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  مرحله فعلی: {getWorkflowStageMeta(village.workflow_stage).label}
                </span>
              </div>
              <div className="text-[11px] text-slate-300">
                کمربسته: <strong className="text-white">{village.assigned_kamarbasteh?.name || "تعیین‌نشده"}</strong> • شرکت:{" "}
                <strong className="text-emerald-300">{village.target_company?.name || "تعیین‌نشده"}</strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
              {WORKFLOW_STAGES.map((st, idx) => {
                const isDone = currentStageIdx > idx;
                const isCurrent = currentStageIdx === idx;
                return (
                  <div
                    key={st.key}
                    className={`rounded-xl border p-2 transition-all duration-300 ${
                      isCurrent
                        ? "border-amber-400 bg-amber-400/15 shadow-[0_0_16px_rgba(251,191,36,0.25)]"
                        : isDone
                          ? "border-emerald-400/40 bg-emerald-500/15"
                          : "border-white/10 bg-white/5 opacity-60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-[11px]">{formatFaNumber(idx + 1)}</span>
                      {isDone ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : isCurrent ? (
                        <span className="h-2 w-2 animate-ping rounded-full bg-amber-400" />
                      ) : null}
                    </div>
                    <div className="mt-1 text-[10px] font-bold leading-tight">{st.short}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {[
              { id: "flow", label: "۱. ارجاع به کمربسته و شرکت", icon: UserCheck },
              { id: "general", label: "۲. شناسنامه عمومی (غربیلک + AI)", icon: Sliders },
              { id: "special", label: "۳. شناسنامه خاص (با دانای روستا)", icon: Award },
              { id: "elements", label: "۴. عملیات و معرفی عناصر/افراد", icon: Users },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold transition ${
                    active
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Assignment */}
          {activeTab === "flow" && (
            <form onSubmit={handleAssign} className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-black text-slate-900">ارجاع پرونده روستا از مرکز به کمربسته و شرکت تخصصی</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">کمربسته (بررسی‌کننده و راهبر روستا) *</label>
                  <select
                    required
                    value={assignKamarId}
                    onChange={(e) => setAssignKamarId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                  >
                    <option value="">انتخاب کمربسته...</option>
                    {kamarbastehs.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} ({k.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">شرکت تخصصی متولی</label>
                  <select
                    value={assignCompanyId}
                    onChange={(e) => setAssignCompanyId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                  >
                    <option value="">انتخاب شرکت...</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.sector ? SECTOR_LABELS[c.sector] : ""})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={assigning}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-700"
              >
                <Send className="h-4 w-4" />
                {assigning ? "در حال ارجاع..." : "تأیید و ارجاع پرونده به کمربسته"}
              </button>
            </form>
          )}

          {/* TAB 2: General Profile with Sliders + Manual + AI */}
          {activeTab === "general" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="text-[11px] font-bold text-emerald-800">جمع امتیاز انسانی کمربسته (از ۱۰۰)</div>
                  <div className="mt-1 text-2xl font-black text-emerald-700 tabular-nums">
                    {formatFaNumber(Math.round(generalHumanTotal * 10) / 10)} / ۱۰۰
                  </div>
                </div>
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-indigo-800">امتیاز تحلیلی هوش مصنوعی</span>
                    <button
                      type="button"
                      onClick={() => handleRunAiScore("general")}
                      disabled={aiRunning}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      {aiRunning ? "در حال تحلیل..." : "ارزیابی هوشمند AI"}
                    </button>
                  </div>
                  <div className="mt-1 text-2xl font-black text-indigo-700 tabular-nums">
                    {generalAiTotal !== null ? `${formatFaNumber(generalAiTotal)} / ۱۰۰` : "محاسبه‌نشده"}
                  </div>
                </div>
              </div>

              {generalAiSummary && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 text-indigo-950">
                  <div className="mb-1 flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-4 w-4 text-indigo-600" />
                    تحلیل هوش مصنوعی از شناسنامه عمومی:
                  </div>
                  <p className="leading-relaxed">{generalAiSummary}</p>
                </div>
              )}

              {/* Sliders + Manual Numeric Inputs */}
              <div className="space-y-3">
                {dossier.general_indicators.map((ind) => {
                  const val = Number(generalScores[ind.id] ?? 0);
                  const aiVal = generalAiScores[ind.id];
                  return (
                    <div key={ind.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900">{ind.title}</div>
                          <div className="text-[11px] text-slate-500">سقف امتیاز شاخص: {formatFaNumber(ind.max_score)}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          {aiVal !== undefined && (
                            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                              AI: {formatFaNumber(aiVal)}
                            </span>
                          )}
                          <input
                            type="number"
                            min={0}
                            max={ind.max_score}
                            step={0.5}
                            value={val}
                            onChange={(e) => {
                              const next = Math.min(ind.max_score, Math.max(0, Number(e.target.value || 0)));
                              setGeneralScores((prev) => ({ ...prev, [ind.id]: next }));
                            }}
                            className="w-20 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-center font-black text-emerald-800"
                          />
                        </div>
                      </div>
                      {/* Interactive Range Slider (غربیلک) */}
                      <input
                        type="range"
                        min={0}
                        max={ind.max_score}
                        step={0.5}
                        value={val}
                        onChange={(e) =>
                          setGeneralScores((prev) => ({ ...prev, [ind.id]: Number(e.target.value) }))
                        }
                        className="h-2.5 w-full cursor-pointer accent-emerald-600"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Capacities discovered in General Profile */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-2 font-bold text-slate-800">ظرفیت‌های موجود در روستا (مبنای باز شدن فیلدهای شناسنامه خاص):</div>
                <div className="flex flex-wrap gap-3">
                  {[
                    { key: "has_ecotourism", label: "دارای ظرفیت بوم‌گردی و گردشگری" },
                    { key: "has_greenhouse", label: "دارای ظرفیت گلخانه و کشاورزی" },
                    { key: "has_livestock", label: "دارای ظرفیت دامداری" },
                    { key: "has_fisheries", label: "دارای ظرفیت شیلات" },
                  ].map((cap) => (
                    <label key={cap.key} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(generalDetails[cap.key as keyof typeof generalDetails])}
                        onChange={(e) =>
                          setGeneralDetails((prev) => ({ ...prev, [cap.key]: e.target.checked }))
                        }
                      />
                      {cap.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <button
                  type="button"
                  onClick={() => handleSubmitProfile("general")}
                  disabled={submittingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-700"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  {submittingProfile ? "در حال ثبت..." : "ثبت شناسنامه عمومی و ارسال به شرکت"}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="یادداشت شرکت (تأیید حداقلیات / اصلاح)..."
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={() => handleReviewDecision("approve_minimum")}
                    className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-4 py-2 font-bold text-white hover:bg-teal-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    تأیید حداقلیات شرکت (ارسال برای شناسنامه خاص)
                  </button>
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={() => handleReviewDecision("request_revision")}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 font-bold text-white hover:bg-amber-600"
                  >
                    بازگشت به کمربسته
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Special Profile with Village Expert + Dynamic Fields + Final Approval */}
          {activeTab === "special" && (
            <div className="space-y-4">
              {!specialUnlocked && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 font-bold text-amber-900">
                  توجه: شناسنامه خاص پس از «تأیید حداقلیات شرکت» در مرحله شناسنامه عمومی باز می‌شود.
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-purple-200 bg-purple-50/70 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-purple-950">نام متخصص و دانای محلی روستا *</label>
                  <input
                    type="text"
                    placeholder="مثلاً استاد حسین رضایی (معتمد و خبره محلی)"
                    value={expertName}
                    onChange={(e) => setExpertName(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-purple-950">سمت / تخصص دانای روستا</label>
                  <input
                    type="text"
                    value={expertRole}
                    onChange={(e) => setExpertRole(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2"
                  />
                </div>
              </div>

              {/* Dynamic Breakdown Fields from General Profile */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                {generalDetails.has_ecotourism && (
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">تعداد دقیق واحدهای بوم‌گردی</label>
                    <input
                      type="number"
                      min={0}
                      value={specialDetails.ecotourism_count}
                      onChange={(e) =>
                        setSpecialDetails((p) => ({ ...p, ecotourism_count: Number(e.target.value || 0) }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                )}
                {generalDetails.has_greenhouse && (
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">تعداد واحدهای گلخانه / باغ</label>
                    <input
                      type="number"
                      min={0}
                      value={specialDetails.greenhouse_count}
                      onChange={(e) =>
                        setSpecialDetails((p) => ({ ...p, greenhouse_count: Number(e.target.value || 0) }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block font-bold text-slate-700">برآورد اشتغال مستقیم (نفر)</label>
                  <input
                    type="number"
                    min={0}
                    value={specialDetails.estimated_jobs}
                    onChange={(e) =>
                      setSpecialDetails((p) => ({ ...p, estimated_jobs: Number(e.target.value || 0) }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                  />
                </div>
              </div>

              {/* Special Score Gauge + AI */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-purple-200 bg-purple-50 p-4">
                  <div className="text-[11px] font-bold text-purple-800">جمع امتیاز شناسنامه خاص (از ۱۰۰)</div>
                  <div className="mt-1 text-2xl font-black text-purple-700 tabular-nums">
                    {formatFaNumber(Math.round(specialHumanTotal * 10) / 10)} / ۱۰۰
                  </div>
                </div>
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-indigo-800">امتیاز هوش مصنوعی (شناسنامه خاص)</span>
                    <button
                      type="button"
                      onClick={() => handleRunAiScore("special")}
                      disabled={aiRunning}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      {aiRunning ? "در حال تحلیل..." : "ارزیابی هوشمند AI"}
                    </button>
                  </div>
                  <div className="mt-1 text-2xl font-black text-indigo-700 tabular-nums">
                    {specialAiTotal !== null ? `${formatFaNumber(specialAiTotal)} / ۱۰۰` : "محاسبه‌نشده"}
                  </div>
                </div>
              </div>

              {specialAiSummary && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 text-indigo-950">
                  <p className="leading-relaxed">{specialAiSummary}</p>
                </div>
              )}

              <div className="space-y-3">
                {dossier.special_indicators.map((ind) => {
                  const val = Number(specialScores[ind.id] ?? 0);
                  const aiVal = specialAiScores[ind.id];
                  return (
                    <div key={ind.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          {ind.title} <span className="text-[11px] text-slate-500">(سقف: {formatFaNumber(ind.max_score)})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {aiVal !== undefined && (
                            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                              AI: {formatFaNumber(aiVal)}
                            </span>
                          )}
                          <input
                            type="number"
                            min={0}
                            max={ind.max_score}
                            step={0.5}
                            value={val}
                            onChange={(e) => {
                              const next = Math.min(ind.max_score, Math.max(0, Number(e.target.value || 0)));
                              setSpecialScores((prev) => ({ ...prev, [ind.id]: next }));
                            }}
                            className="w-20 rounded-xl border border-purple-300 bg-purple-50 px-2.5 py-1 text-center font-black text-purple-800"
                          />
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={ind.max_score}
                        step={0.5}
                        value={val}
                        onChange={(e) =>
                          setSpecialScores((prev) => ({ ...prev, [ind.id]: Number(e.target.value) }))
                        }
                        className="h-2.5 w-full cursor-pointer accent-purple-600"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <button
                  type="button"
                  onClick={() => handleSubmitProfile("special")}
                  disabled={submittingProfile || !expertName.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  <Award className="h-4 w-4" />
                  {submittingProfile ? "در حال ثبت..." : "ثبت شناسنامه خاص و ارسال به نقش‌های بالاسری"}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={() => handleReviewDecision("enter_operations")}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    تأیید نهایی بالاسری و ورود به عملیات
                  </button>
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={() => handleReviewDecision("reject")}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 font-bold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-4 w-4" />
                    رد پرونده
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Operations & Village Elements / Beneficiaries */}
          {activeTab === "elements" && (
            <div className="space-y-4">
              {!operationsUnlocked && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 font-bold text-amber-900">
                  این روستا هنوز «تأیید نهایی بالاسری» را دریافت نکرده است؛ پس از تأیید نهایی، معرفی عناصر و افراد برای تسهیلات و خدمات فعال می‌شود.
                </div>
              )}

              <form onSubmit={handleIntroduceElement} className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="font-black text-emerald-950">معرفی طرح، شغل، فرد یا عنصر جدید روستا توسط کمربسته</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">نوع عنصر/واحد *</label>
                    <select
                      required
                      value={elemTypeId}
                      onChange={(e) => setElemTypeId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    >
                      {dossier.element_types.map((et) => (
                        <option key={et.id} value={et.id}>
                          {et.title} ({et.unit_label})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-bold text-slate-700">عنوان طرح / شغل / واحد معرفی‌شده *</label>
                    <input
                      type="text"
                      required
                      placeholder="مثلاً احداث گلخانه ۵۰۰ متری یا راه‌اندازی اقامتگاه بوم‌گردی..."
                      value={elemTitle}
                      onChange={(e) => setElemTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">نام بهره‌بردار / متقاضی</label>
                    <input
                      type="text"
                      value={elemBeneficiary}
                      onChange={(e) => setElemBeneficiary(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">کد ملی (محرمانه پنل)</label>
                    <input
                      type="text"
                      value={elemNationalCode}
                      onChange={(e) => setElemNationalCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">شماره تماس</label>
                    <input
                      type="text"
                      value={elemPhone}
                      onChange={(e) => setElemPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">نوع حمایت / خدمت</label>
                    <select
                      value={elemSupportType}
                      onChange={(e) => setElemSupportType(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    >
                      {Object.entries(SUPPORT_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">مبلغ درخواستی (ریال)</label>
                    <input
                      type="number"
                      min={0}
                      value={elemAmount}
                      onChange={(e) => setElemAmount(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">تعداد / ظرفیت</label>
                    <input
                      type="number"
                      min={1}
                      value={elemQty}
                      onChange={(e) => setElemQty(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingElem}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  {savingElem ? "در حال ثبت..." : "معرفی برای دریافت خدمت / تسهیلات"}
                </button>
              </form>

              {/* Introduced Elements List */}
              <div className="space-y-2.5">
                {dossier.elements.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 py-8 text-center text-slate-500">
                    هنوز عنصر یا فردی برای این روستا معرفی نشده است.
                  </div>
                ) : (
                  dossier.elements.map((el) => (
                    <div
                      key={el.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-slate-900">{el.title}</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {el.element_type?.title}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {ELEMENT_STATUS_LABELS[el.status] || el.status}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          متقاضی: {el.beneficiary_name || "ثبت‌نشده"} • حمایت: {SUPPORT_TYPE_LABELS[el.support_type] || el.support_type} • مبلغ درخواستی:{" "}
                          {formatFaNumber(el.requested_amount)} ریال
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateElementStatus(el.id, "approved", el.requested_amount)}
                          className="rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-teal-700"
                        >
                          تأیید
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateElementStatus(el.id, "funded", el.requested_amount)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          تخصیص تسهیلات
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
