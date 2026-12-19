"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Coins,
  Download,
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { apiFetch, ApiError, API_BASE_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatFaDate, formatFaNumber, SECTOR_LABELS } from "@/lib/persian";
import {
  InvestmentInquiry,
  InvestmentOpportunity,
  Sector,
  Village,
} from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox, SectorBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

const OPP_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  draft: { label: "پیش‌نویس", cls: "bg-slate-100 text-slate-700" },
  pending_review: { label: "در انتظار تأیید مدیر", cls: "bg-amber-100 text-amber-800" },
  published: { label: "منتشرشده در سایت", cls: "bg-emerald-100 text-emerald-800" },
  funded: { label: "تکمیل جذب سرمایه", cls: "bg-sky-100 text-sky-800" },
  closed: { label: "بسته شده", cls: "bg-rose-100 text-rose-800" },
};

const INQ_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  new: { label: "جدید", cls: "bg-rose-100 text-rose-800" },
  contacted: { label: "تماس گرفته شد", cls: "bg-amber-100 text-amber-800" },
  negotiating: { label: "در حال مذاکره", cls: "bg-indigo-100 text-indigo-800" },
  approved: { label: "تأیید / مشارکت", cls: "bg-emerald-100 text-emerald-800" },
  closed: { label: "بسته شده", cls: "bg-slate-100 text-slate-700" },
};

const INQ_TYPE_LABELS: Record<string, string> = {
  register_interest: "اعلام آمادگی سرمایه‌گذاری",
  question: "پرسش درباره طرح",
  meeting_request: "درخواست جلسه معرفی",
};

interface SummaryStats {
  total_opportunities: number;
  published_count: number;
  pending_review_count: number;
  total_required_capital: number;
  total_raised_capital: number;
  total_inquiries: number;
  new_inquiries: number;
}

export default function InvestmentsAdminPage() {
  const { user, token } = useAuth();
  const [activeTab, setActiveTab] = useState<"opportunities" | "inquiries" | "analytics">("opportunities");
  const [opportunities, setOpportunities] = useState<InvestmentOpportunity[]>([]);
  const [summary, setSummary] = useState<SummaryStats | null>(null);
  const [inquiries, setInquiries] = useState<InvestmentInquiry[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [oppStatusFilter, setOppStatusFilter] = useState("");
  const [inqStatusFilter, setInqStatusFilter] = useState("");
  const [selectedOppIdForInq, setSelectedOppIdForInq] = useState("");

  // AI Generate Modal
  const [aiOpen, setAiOpen] = useState(false);
  const [aiVillageId, setAiVillageId] = useState("");
  const [aiSector, setAiSector] = useState<Sector>("agriculture");
  const [aiGenerating, setAiGenerating] = useState(false);

  // Create Manual Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    village_id: "",
    title: "",
    sector: "agriculture" as Sector,
    summary: "",
    description: "",
    required_capital: "2000000000",
    min_investment: "150000000",
    expected_roi_pct: "30",
    payback_months: "24",
    risk_level: "medium",
    cover_image_url: "/intro/village-real.jpg",
    is_featured: false,
  });

  // Reply Modal
  const [replyTarget, setReplyTarget] = useState<InvestmentInquiry | null>(null);
  const [replyStatus, setReplyStatus] = useState("contacted");
  const [replyText, setReplyText] = useState("");
  const [replyNotes, setReplyNotes] = useState("");
  const [savingReply, setSavingReply] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const oppQs = new URLSearchParams();
      if (oppStatusFilter) oppQs.set("status", oppStatusFilter);
      const inqQs = new URLSearchParams();
      if (inqStatusFilter) inqQs.set("status", inqStatusFilter);

      const inqPath = selectedOppIdForInq
        ? `/investments/${selectedOppIdForInq}/inquiries?${inqQs.toString()}`
        : `/investments/inquiries?${inqQs.toString()}`;

      const [oppsRes, inqRes, vilRes] = await Promise.all([
        apiFetch<InvestmentOpportunity[]>(`/investments?${oppQs.toString()}`),
        apiFetch<InvestmentInquiry[]>(inqPath),
        apiFetch<Village[]>("/villages?per_page=100"),
      ]);
      setOpportunities(oppsRes.data || []);
      setSummary((oppsRes.meta?.summary as SummaryStats) || null);
      setInquiries(inqRes.data || []);
      setVillages(vilRes.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت اطلاعات فرصت‌های سرمایه‌گذاری.");
    } finally {
      setLoading(false);
    }
  }, [oppStatusFilter, inqStatusFilter, selectedOppIdForInq]);

  useEffect(() => {
    if (!user) return;
    const t = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, [user, loadAll]);

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiVillageId) return;
    setAiGenerating(true);
    setError(null);
    try {
      await apiFetch("/investments/ai-generate", {
        method: "POST",
        body: {
          village_id: Number(aiVillageId),
          sector: aiSector,
        },
      });
      setAiOpen(false);
      setFeedback("پیش‌نویس فرصت سرمایه‌گذاری توسط هوش مصنوعی ایجاد و با وضعیت «در انتظار تأیید مدیر» ذخیره شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تولید هوشمند فرصت.");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.village_id || !form.title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiFetch("/investments", {
        method: "POST",
        body: {
          ...form,
          village_id: Number(form.village_id),
          required_capital: Number(form.required_capital || 0),
          min_investment: Number(form.min_investment || 0),
          expected_roi_pct: Number(form.expected_roi_pct || 0),
          payback_months: Number(form.payback_months || 24),
        },
      });
      setCreateOpen(false);
      setForm({ ...form, title: "", summary: "", description: "" });
      setFeedback("فرصت سرمایه‌گذاری جدید در وضعیت «در انتظار تأیید مدیر» ثبت شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت فرصت سرمایه‌گذاری.");
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (opp: InvestmentOpportunity, status: string, isFeatured?: boolean) => {
    try {
      await apiFetch(`/investments/${opp.id}/status`, {
        method: "PATCH",
        body: {
          status,
          ...(isFeatured !== undefined ? { is_featured: isFeatured } : {}),
        },
      });
      setFeedback("وضعیت فرصت سرمایه‌گذاری به‌روزرسانی شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تغییر وضعیت فرصت.");
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("آیا از حذف این فرصت سرمایه‌گذاری مطمئن هستید؟")) return;
    try {
      await apiFetch(`/investments/${id}`, { method: "DELETE" });
      setFeedback("فرصت سرمایه‌گذاری حذف شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در حذف فرصت.");
    }
  };

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTarget) return;
    setSavingReply(true);
    try {
      await apiFetch(`/investment-inquiries/${replyTarget.id}`, {
        method: "PATCH",
        body: {
          status: replyStatus,
          admin_response: replyText,
          internal_notes: replyNotes,
        },
      });
      setReplyTarget(null);
      setFeedback("پاسخ و وضعیت متقاضی با موفقیت ثبت شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت پاسخ.");
    } finally {
      setSavingReply(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/investments/inquiries/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "investment-inquiries.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("خطا در دریافت خروجی اکسل.");
    }
  };

  return (
    <AppShell
      title="مدیریت فرصت‌های سرمایه‌گذاری"
      subtitle="تولید هوشمند فرصت‌ها از پرونده روستاها، تأیید و انتشار در درگاه عمومی و مدیریت ثبت‌نام سرمایه‌گذاران"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (villages.length > 0 && !aiVillageId) setAiVillageId(String(villages[0].id));
              setAiOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            <Bot className="h-4 w-4" />
            پیشنهاد هوشمند با AI
          </button>
          <button
            type="button"
            onClick={() => {
              if (villages.length > 0 && !form.village_id) setForm((p) => ({ ...p, village_id: String(villages[0].id) }));
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            ثبت فرصت جدید
          </button>
        </div>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {/* Refined Minimal KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">کل فرصت‌ها</div>
              <div className="mt-1 text-2xl font-black text-[var(--text-primary)] tabular-nums">
                {formatFaNumber(summary.total_opportunities)}
              </div>
              <div className="mt-0.5 text-[10px] font-bold text-emerald-600">
                {formatFaNumber(summary.published_count)} فعال • {formatFaNumber(summary.pending_review_count)} منتظر تأیید
              </div>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <Coins className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">سرمایه مورد نیاز</div>
              <div className="mt-1 text-xl font-black text-sky-700 dark:text-sky-400 tabular-nums">
                {formatFaNumber(Math.round(summary.total_required_capital / 1_000_000))}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">میلیون تومان</div>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
              <TrendingUp className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">سرمایه جذب‌شده</div>
              <div className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatFaNumber(Math.round(summary.total_raised_capital / 1_000_000))}
              </div>
              <div className="mt-0.5 text-[10px] font-bold text-emerald-600">
                {summary.total_required_capital > 0
                  ? `${formatFaNumber(Math.round((summary.total_raised_capital / summary.total_required_capital) * 100))}٪ تحقق`
                  : "۰٪ تحقق"}
              </div>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">متقاضیان و سوالات</div>
              <div className="mt-1 text-2xl font-black text-amber-600 tabular-nums">
                {formatFaNumber(summary.total_inquiries)}
              </div>
              <div className="mt-0.5 text-[10px] font-bold text-rose-600">
                {formatFaNumber(summary.new_inquiries)} درخواست جدید
              </div>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              <MessageSquare className="h-5 w-5" />
            </span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-3">
        {[
          { id: "opportunities", label: "فهرست فرصت‌ها", icon: Coins },
          { id: "inquiries", label: `ثبت‌نام‌کننده‌ها و سوالات (${formatFaNumber(inquiries.length)})`, icon: MessageSquare },
          { id: "analytics", label: "آمار و عملکرد", icon: TrendingUp },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-14">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        </div>
      ) : activeTab === "opportunities" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={oppStatusFilter}
              onChange={(e) => setOppStatusFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
            >
              <option value="">همه وضعیت‌ها</option>
              {Object.entries(OPP_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] divide-y divide-[var(--border-color)]">
            {opportunities.map((opp) => {
              const st = OPP_STATUS_LABELS[opp.status || "pending_review"] || OPP_STATUS_LABELS.pending_review;
              const pct = opp.required_capital > 0 ? Math.min(100, Math.round((opp.raised_capital / opp.required_capital) * 100)) : 0;
              return (
                <div
                  key={opp.id}
                  className="flex flex-col gap-3 p-3.5 text-xs transition hover:bg-[var(--bg-canvas)]/70 lg:flex-row lg:items-center lg:justify-between"
                >
                  {/* Right: Thumbnail + Title + Meta */}
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <img
                      src={opp.cover_image_url || "/intro/village-real.jpg"}
                      alt={opp.title}
                      className="h-14 w-20 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-extrabold text-[var(--text-primary)]">{opp.title}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                        {opp.ai_generated && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            AI {formatFaNumber(opp.ai_confidence_score || 0)}٪
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                        <SectorBadge sector={opp.sector} />
                        <span>{opp.village?.province?.name || opp.province_name} • روستای {opp.village?.name || opp.village_name}</span>
                      </div>
                    </div>
                  </div>

                  {/* Middle: Capital + Compact Progress */}
                  <div className="w-full shrink-0 space-y-1 lg:w-52">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[var(--text-primary)] tabular-nums">
                        {formatFaNumber(Math.round(opp.required_capital / 1_000_000))} م.ت
                      </span>
                      <span className="font-bold text-emerald-700">{formatFaNumber(pct)}٪ جذب</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {/* Left: Compact Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOppIdForInq(String(opp.id));
                        setActiveTab("inquiries");
                      }}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-bold hover:bg-[var(--bg-subtle)]"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-slate-500" />
                      {formatFaNumber(opp.inquiries_count || 0)} متقاضی
                    </button>
                    {opp.status !== "published" ? (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(opp, "published")}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        انتشار
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(opp, "pending_review")}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-600"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        توقف
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStatusChange(opp, opp.status || "published", !opp.is_featured)}
                      title="نمایش ویژه"
                      className={`rounded-lg p-1.5 ${opp.is_featured ? "bg-amber-100 text-amber-600" : "bg-slate-100 text-slate-400 hover:text-amber-600"}`}
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(opp.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {opportunities.length === 0 && (
              <div className="py-10 text-center text-xs text-[var(--text-secondary)]">فرصت سرمایه‌گذاری با این فیلتر یافت نشد.</div>
            )}
          </div>
        </div>
      ) : activeTab === "inquiries" ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <select
                value={selectedOppIdForInq}
                onChange={(e) => setSelectedOppIdForInq(e.target.value)}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <option value="">همه طرح‌ها</option>
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
              <select
                value={inqStatusFilter}
                onChange={(e) => setInqStatusFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <option value="">همه وضعیت‌ها</option>
                {Object.entries(INQ_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              خروجی Excel / CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3 py-2.5">کد رهگیری</th>
                  <th className="px-3 py-2.5">نام متقاضی / تماس</th>
                  <th className="px-3 py-2.5">طرح مورد نظر</th>
                  <th className="px-3 py-2.5">نوع / سرمایه پیشنهادی</th>
                  <th className="px-3 py-2.5">وضعیت</th>
                  <th className="px-3 py-2.5">تاریخ</th>
                  <th className="px-3 py-2.5">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {inquiries.map((inq) => {
                  const st = INQ_STATUS_LABELS[inq.status] || INQ_STATUS_LABELS.new;
                  return (
                    <tr key={inq.id}>
                      <td className="px-3 py-2.5 font-mono text-[11px]">{inq.tracking_code}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold">{inq.full_name}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]" dir="ltr">{inq.phone}</div>
                      </td>
                      <td className="px-3 py-2.5 max-w-[200px] truncate">{inq.opportunity?.title}</td>
                      <td className="px-3 py-2.5">
                        <div>{INQ_TYPE_LABELS[inq.inquiry_type] || inq.inquiry_type}</div>
                        {inq.estimated_budget > 0 && (
                          <div className="text-[11px] font-bold text-emerald-700">
                            {formatFaNumber(Math.round(inq.estimated_budget / 1_000_000))} میلیون تومان
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">{formatFaDate(inq.created_at)}</td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(inq);
                            setReplyStatus(inq.status === "new" ? "contacted" : inq.status);
                            setReplyText(inq.admin_response || "");
                            setReplyNotes(inq.internal_notes || "");
                          }}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-700"
                        >
                          بررسی / پاسخ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {inquiries.length === 0 && (
              <p className="py-10 text-center text-xs text-[var(--text-secondary)]">هنوز درخواست یا سوالی ثبت نشده است.</p>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="space-y-4 text-xs lg:col-span-7" title="تحقق جذب سرمایه به تفکیک حوزه تخصصی">
            <div className="space-y-3.5">
              {(Object.keys(SECTOR_LABELS) as Sector[]).map((sec) => {
                const list = opportunities.filter((o) => o.sector === sec);
                const req = list.reduce((s, o) => s + o.required_capital, 0);
                const raised = list.reduce((s, o) => s + o.raised_capital, 0);
                const pct = req > 0 ? Math.round((raised / req) * 100) : 0;
                return (
                  <div key={sec} className="space-y-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <SectorBadge sector={sec} />
                        <span className="font-bold text-[var(--text-primary)]">{formatFaNumber(list.length)} طرح</span>
                      </div>
                      <span className="font-black text-emerald-700 tabular-nums">{formatFaNumber(pct)}٪ جذب</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>جذب‌شده: {formatFaNumber(Math.round(raised / 1_000_000))} م.ت</span>
                      <span>هدف: {formatFaNumber(Math.round(req / 1_000_000))} م.ت</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-4 text-xs lg:col-span-5" title="قیف وضعیت فرصت‌ها و سرنخ‌ها">
            <div className="space-y-2.5">
              {Object.entries(OPP_STATUS_LABELS).map(([k, meta]) => {
                const cnt = opportunities.filter((o) => (o.status || "pending_review") === k).length;
                const pct = opportunities.length > 0 ? Math.round((cnt / opportunities.length) * 100) : 0;
                return (
                  <div key={k} className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.cls}`}>{meta.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--text-secondary)]">{formatFaNumber(pct)}٪</span>
                      <span className="font-black text-[var(--text-primary)] tabular-nums">{formatFaNumber(cnt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* AI Generate Modal */}
      <Modal open={aiOpen} onClose={() => setAiOpen(false)} title="تولید هوشمند فرصت سرمایه‌گذاری با هوش مصنوعی" maxWidth="max-w-lg">
        <form onSubmit={handleAiGenerate} className="space-y-4 text-xs">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-indigo-900">
            هوش مصنوعی بر اساس شناسنامه روستا، وضعیت آب، زیرساخت و ظرفیت اقتصادی، پیش‌نویس فرصت سرمایه‌گذاری را ایجاد می‌کند. خروجی در وضعیت <strong>«در انتظار تأیید مدیر»</strong> ذخیره می‌شود و قبل از تأیید شما در سایت نمایش داده نمی‌شود.
          </div>
          <div>
            <label className="mb-1 block font-bold">انتخاب روستا *</label>
            <select
              required
              value={aiVillageId}
              onChange={(e) => setAiVillageId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.province?.name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-bold">حوزه تخصصی طرح</label>
            <select
              value={aiSector}
              onChange={(e) => setAiSector(e.target.value as Sector)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              {Object.entries(SECTOR_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={aiGenerating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {aiGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            تولید پیش‌نویس هوشمند
          </button>
        </form>
      </Modal>

      {/* Manual Create Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="ثبت فرصت سرمایه‌گذاری جدید" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">روستا *</label>
              <select
                required
                value={form.village_id}
                onChange={(e) => setForm({ ...form, village_id: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.province?.name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">حوزه تخصصی *</label>
              <select
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value as Sector })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {Object.entries(SECTOR_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <input
            type="text"
            required
            placeholder="عنوان فرصت سرمایه‌گذاری *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
          <textarea
            required
            rows={2}
            placeholder="خلاصه کوتاه برای کارت صفحه اصلی *"
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold">سرمایه مورد نیاز (تومان)</label>
              <input
                type="number"
                value={form.required_capital}
                onChange={(e) => setForm({ ...form, required_capital: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">حداقل مشارکت (تومان)</label>
              <input
                type="number"
                value={form.min_investment}
                onChange={(e) => setForm({ ...form, min_investment: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">بازدهی برآوردی (٪)</label>
              <input
                type="number"
                step="0.5"
                value={form.expected_roi_pct}
                onChange={(e) => setForm({ ...form, expected_roi_pct: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            {creating ? "در حال ثبت..." : "ثبت فرصت (در انتظار تأیید مدیر)"}
          </button>
        </form>
      </Modal>

      {/* Inquiry Reply Modal */}
      <Modal
        open={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title={replyTarget ? `بررسی درخواست ${replyTarget.full_name}` : ""}
        maxWidth="max-w-lg"
      >
        {replyTarget && (
          <form onSubmit={handleSaveReply} className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div><strong>طرح:</strong> {replyTarget.opportunity?.title}</div>
              <div><strong>کد رهگیری:</strong> <span className="font-mono">{replyTarget.tracking_code}</span></div>
              <div><strong>موبایل:</strong> <span dir="ltr">{replyTarget.phone}</span></div>
              {replyTarget.question_text && (
                <div className="mt-2 rounded-lg bg-white p-2 border border-slate-200">
                  <strong>سوال / پیام متقاضی:</strong>
                  <p className="mt-1">{replyTarget.question_text}</p>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block font-bold">وضعیت پیگیری</label>
              <select
                value={replyStatus}
                onChange={(e) => setReplyStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {Object.entries(INQ_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">پاسخ قابل نمایش برای متقاضی</label>
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">یادداشت داخلی (محرمانه)</label>
              <textarea
                rows={2}
                value={replyNotes}
                onChange={(e) => setReplyNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={savingReply}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              ذخیره پاسخ و وضعیت
            </button>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
