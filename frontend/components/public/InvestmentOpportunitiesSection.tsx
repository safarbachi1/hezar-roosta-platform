"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { formatFaNumber, SECTOR_LABELS } from "@/lib/persian";
import { InvestmentOpportunity, Sector } from "@/lib/types";
import { SectorBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";

const RISK_LABELS: Record<string, { label: string; cls: string }> = {
  low: { label: "ریسک پایین", cls: "bg-emerald-100 text-emerald-800" },
  medium: { label: "ریسک متوسط", cls: "bg-amber-100 text-amber-800" },
  high: { label: "ریسک بالا", cls: "bg-rose-100 text-rose-800" },
};

const FALLBACK_OPPORTUNITIES: InvestmentOpportunity[] = [
  {
    id: 1,
    code: "INV-1405-01",
    title: "توسعه مجتمع گلخانه هیدروپونیک و فرآوری گیاهان دارویی",
    sector: "agriculture",
    summary: "احداث و بهره‌برداری از فاز دوم گلخانه‌های هوشمند با سیستم آبیاری قطره‌ای و بسته‌بندی صادراتی.",
    description: "فرصت سرمایه‌گذاری با بازدهی پایدار مبتنی بر داده‌های واقعی شناسنامه روستا و تحلیل هوش مصنوعی.",
    required_capital: 4500000000,
    min_investment: 250000000,
    raised_capital: 1850000000,
    funding_progress_pct: 41.1,
    expected_roi_pct: 34.5,
    payback_months: 22,
    risk_level: "low",
    ai_generated: true,
    ai_confidence_score: 88.5,
    cover_image_url: "/intro/village-real.jpg",
    is_featured: true,
    village_id: 1,
    village_name: "روستای هدف کشاورزی",
    province_name: "فارس",
    company_name: "شرکت کشت و صنعت مردمی",
    is_demo: true,
  },
  {
    id: 2,
    code: "INV-1405-02",
    title: "شبکه اقامتگاه‌های بوم‌گردی و بازارچه صنایع‌دستی",
    sector: "tourism",
    summary: "مرمت خانه‌های اصیل روستایی و راه‌اندازی واحدهای اقامتی بوم‌گردی با اشتغال مستقیم جوانان.",
    required_capital: 2800000000,
    min_investment: 150000000,
    raised_capital: 1100000000,
    funding_progress_pct: 39.3,
    expected_roi_pct: 31,
    payback_months: 26,
    risk_level: "medium",
    ai_generated: true,
    ai_confidence_score: 82,
    cover_image_url: "/intro/tehran-alborz.jpg",
    is_featured: true,
    village_id: 2,
    village_name: "ماسوله",
    province_name: "گیلان",
    company_name: "شرکت بوم‌گردی هزار روستا",
    is_demo: true,
  },
];

export function InvestmentOpportunitiesSection({
  onShowOnMap,
}: {
  onShowOnMap?: (lat: number, lng: number, label: string) => void;
}) {
  const [opportunities, setOpportunities] = useState<InvestmentOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [sectorFilter, setSectorFilter] = useState<string>("");
  const [selected, setSelected] = useState<InvestmentOpportunity | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollBy = (offset: number) => {
    scrollRef.current?.scrollBy({ left: offset, behavior: "smooth" });
  };

  // Inquiry form state
  const [inqType, setInqType] = useState<"register_interest" | "question" | "meeting_request">("register_interest");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [budget, setBudget] = useState("250000000");
  const [questionText, setQuestionText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackingCode, setTrackingCode] = useState<string | null>(null);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      const qs = sectorFilter ? `?sector=${sectorFilter}` : "";
      const res = await apiFetch<InvestmentOpportunity[]>(`/public/investments${qs}`, { token: null });
      setOpportunities(res.data && res.data.length > 0 ? res.data : FALLBACK_OPPORTUNITIES);
    } catch {
      setOpportunities(FALLBACK_OPPORTUNITIES);
    } finally {
      setLoading(false);
    }
  }, [sectorFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadOpportunities();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadOpportunities]);

  const handleOpenDetail = (opp: InvestmentOpportunity, defaultType: "register_interest" | "question" = "register_interest") => {
    setSelected(opp);
    setInqType(defaultType);
    setTrackingCode(null);
    setError(null);
    setBudget(String(opp.min_investment || 150000000));
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ tracking_code: string }>(`/public/investments/${selected.id}/inquiries`, {
        method: "POST",
        token: null,
        body: {
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          estimated_budget: inqType === "question" ? 0 : Number(budget || 0),
          inquiry_type: inqType,
          question_text: questionText.trim() || null,
        },
      });
      setTrackingCode(res.data.tracking_code);
      setQuestionText("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت درخواست. لطفاً دوباره تلاش کنید.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="investments-section"
      className="scroll-mt-24 py-2"
    >
      <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-7">
        {/* Minimal Header */}
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[var(--border-color)] pb-5 lg:flex-row lg:items-end">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              پیشنهاد هوشمند AI • تأییدشده توسط شرکت‌های تخصصی
            </div>
            <h2 className="text-xl font-black tracking-tight text-[var(--text-primary)] sm:text-2xl">
              فرصت‌های سرمایه‌گذاری روستایی
            </h2>
            <p className="max-w-xl text-xs text-[var(--text-secondary)]">
              طرح‌های منتخب کشاورزی، گردشگری، دامداری و شیلات آماده مشارکت شفاف و مستقیم
            </p>
          </div>

          {/* Clean Pill Filters + Carousel Arrows */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "", label: "همه" },
                { id: "agriculture", label: "کشاورزی" },
                { id: "tourism", label: "گردشگری" },
                { id: "livestock", label: "دامداری" },
                { id: "fisheries", label: "شیلات" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSectorFilter(f.id);
                    scrollRef.current?.scrollTo({ left: 0, behavior: "smooth" });
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    sectorFilter === f.id
                      ? "bg-emerald-700 text-white shadow-sm"
                      : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950/40"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 border-r border-[var(--border-color)] pr-2">
              <button
                type="button"
                onClick={() => scrollBy(320)}
                aria-label="اسکرول به راست"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition hover:border-emerald-400 hover:text-emerald-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollBy(-320)}
                aria-label="اسکرول به چپ"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition hover:border-emerald-400 hover:text-emerald-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Single-Row Horizontal Carousel (Fixed Height, Never Wraps Vertically) */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
          </div>
        ) : (
          <div
            ref={scrollRef}
            className="flex items-stretch gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
          >
            {opportunities.map((opp) => {
              const risk = RISK_LABELS[opp.risk_level] || RISK_LABELS.medium;
              const pct =
                opp.funding_progress_pct ??
                (opp.required_capital > 0
                  ? Math.min(100, Math.round((opp.raised_capital / opp.required_capital) * 100))
                  : 0);
              return (
                <article
                  key={opp.id}
                  className="village-gradient-stroke group w-[278px] shrink-0 snap-start hover:-translate-y-0.5 sm:w-[292px]"
                >
                  <div className="village-gradient-stroke-inner flex h-full flex-col">
                  {/* Clean Image */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                    <img
                      src={opp.cover_image_url || "/intro/village-real.jpg"}
                      alt={opp.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />
                    <div className="absolute top-2.5 right-2.5">
                      <SectorBadge sector={opp.sector as Sector} />
                    </div>
                    {opp.ai_generated && (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                        <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                        {formatFaNumber(opp.ai_confidence_score || 0)}٪
                      </span>
                    )}
                    <div className="absolute bottom-2 right-2.5 left-2.5 flex items-center justify-between text-[11px] font-semibold text-white">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 shrink-0 text-amber-300" />
                        {opp.province_name}، {opp.village_name}
                      </span>
                    </div>
                  </div>

                  {/* Minimal Body */}
                  <div className="flex flex-1 flex-col justify-between p-4 text-xs">
                    <div>
                      <h3 className="line-clamp-2 min-h-[2.5rem] text-[13px] font-extrabold leading-snug text-[var(--text-primary)]">
                        {opp.title}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {opp.summary}
                      </p>
                    </div>

                    <div className="mt-4 space-y-3 border-t border-[var(--border-color)] pt-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <div>
                          <div className="text-[10px] text-[var(--text-secondary)]">سرمایه مورد نیاز</div>
                          <div className="font-black text-[var(--text-primary)] tabular-nums">
                            {formatFaNumber(Math.round(opp.required_capital / 1_000_000))} میلیون تومان
                          </div>
                        </div>
                        <div className="text-left">
                          <div className="text-[10px] text-[var(--text-secondary)]">بازدهی سالانه</div>
                          <div className="inline-flex items-center gap-0.5 font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                            <TrendingUp className="h-3 w-3" />
                            {opp.expected_roi_pct ? `${formatFaNumber(opp.expected_roi_pct)}٪` : "—"}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                          <span>{formatFaNumber(pct)}٪ جذب‌شده</span>
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${risk.cls}`}>{risk.label}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(opp, "register_interest")}
                          className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-emerald-800"
                        >
                          مشاهده و ثبت‌نام
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(opp, "question")}
                          title="ثبت سوال درباره طرح"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] transition hover:border-emerald-300 hover:text-emerald-700"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail + Registration & Question Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.title : ""}
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="relative h-48 w-full overflow-hidden rounded-2xl">
              <img
                src={selected.cover_image_url || "/intro/village-real.jpg"}
                alt={selected.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 to-transparent" />
              <div className="absolute bottom-3 right-3 left-3 flex flex-wrap items-center justify-between gap-2 text-white">
                <div className="font-bold">
                  {selected.province_name} • {selected.county_name ? `${selected.county_name} • ` : ""}روستای {selected.village_name}
                </div>
                {onShowOnMap && selected.lat && selected.lng && (
                  <button
                    type="button"
                    onClick={() => {
                      const { lat, lng, village_name, title } = selected;
                      setSelected(null);
                      if (lat && lng) onShowOnMap(lat, lng, village_name || title);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-slate-950"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    مشاهده روی نقشه
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">سرمایه مورد نیاز</div>
                <div className="mt-0.5 font-black">{formatFaNumber(Math.round(selected.required_capital / 1_000_000))} میلیون تومان</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">حداقل مشارکت</div>
                <div className="mt-0.5 font-black">{formatFaNumber(Math.round(selected.min_investment / 1_000_000))} میلیون تومان</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <div className="text-[11px] text-emerald-700">بازدهی سالانه برآوردی</div>
                <div className="mt-0.5 font-black text-emerald-800">{selected.expected_roi_pct ? `${formatFaNumber(selected.expected_roi_pct)}٪` : "—"}</div>
              </div>
              <div className="rounded-xl bg-indigo-50 p-3">
                <div className="text-[11px] text-indigo-700">بازگشت سرمایه</div>
                <div className="mt-0.5 font-black text-indigo-800">{selected.payback_months ? `${formatFaNumber(selected.payback_months)} ماه` : "—"}</div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 leading-relaxed text-slate-700">
              <div className="mb-1 font-extrabold text-slate-900">توضیح اجرایی پروژه ({SECTOR_LABELS[selected.sector]})</div>
              {selected.description || selected.summary}
            </div>

            {selected.ai_analysis_json && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div className="mb-2 flex items-center gap-1.5 font-extrabold text-indigo-900">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  جمع‌بندی تحلیل هوشمند AI (میزان اطمینان: {formatFaNumber(selected.ai_confidence_score || 0)}٪)
                </div>
                <ul className="list-inside list-disc space-y-1 text-indigo-950">
                  {(selected.ai_analysis_json.strengths || []).map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Inquiry / Registration Form */}
            {trackingCode ? (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h4 className="mt-2 text-sm font-black text-emerald-900">درخواست شما با موفقیت ثبت شد!</h4>
                <p className="mt-1 text-emerald-800">
                  کد رهگیری شما: <strong className="font-mono text-base">{trackingCode}</strong>
                </p>
                <p className="mt-1 text-[11px] text-emerald-700">کارشناسان شرکت تخصصی در اسرع وقت با شما تماس می‌گیرند.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmitInquiry} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "register_interest", label: "اعلام آمادگی سرمایه‌گذاری" },
                    { id: "question", label: "ثبت سوال درباره این طرح" },
                    { id: "meeting_request", label: "درخواست جلسه معرفی" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setInqType(tab.id as typeof inqType)}
                      className={`rounded-xl px-3 py-1.5 font-bold transition ${
                        inqType === tab.id ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {error && <div className="rounded-xl bg-rose-50 p-2.5 text-rose-700">{error}</div>}

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="نام و نام خانوادگی *"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="شماره تماس (موبایل) *"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                    dir="ltr"
                  />
                  <input
                    type="email"
                    placeholder="ایمیل (اختیاری)"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                    dir="ltr"
                  />
                  {inqType !== "question" && (
                    <input
                      type="number"
                      min={0}
                      placeholder="میزان سرمایه پیشنهادی (تومان)"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                  )}
                </div>
                <textarea
                  rows={3}
                  placeholder={inqType === "question" ? "سوال خود درباره این طرح را بنویسید..." : "توضیحات تکمیلی یا سوال (اختیاری)..."}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    اطلاعات تماس شما محرمانه می‌ماند و منتشر نمی‌شود.
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    ثبت و دریافت کد رهگیری
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
