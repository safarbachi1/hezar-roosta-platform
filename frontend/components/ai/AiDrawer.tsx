"use client";

import React, { useState } from "react";
import { AlertTriangle, BookOpen, Bot, Loader2, ScanSearch, Send, ShieldAlert, Sparkles, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PROJECT_STATUS_LABELS, formatFaNumber } from "@/lib/persian";
import { AiQueryResult, AnomalyScanResult } from "@/lib/types";
import { AlertBox } from "@/components/ui/Badge";

export function AiDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { hasRole } = useAuth();
  const [tab, setTab] = useState<"rag" | "anomalies">("rag");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ragResult, setRagResult] = useState<AiQueryResult | null>(null);
  const [anomalyResult, setAnomalyResult] = useState<AnomalyScanResult | null>(null);

  const canScanAnomalies = hasRole([
    "holding_admin",
    "holding_exec",
    "company_ceo",
    "company_pm",
    "supervisor",
    "evaluator",
  ]);

  if (!open) return null;

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AiQueryResult>("/ai/assistant/query", {
        method: "POST",
        body: { query: query.trim() },
      });
      setRagResult(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت پاسخ هوشمند.");
    } finally {
      setLoading(false);
    }
  }

  async function handleScanAnomalies() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AnomalyScanResult>("/ai/anomalies/scan", {
        method: "POST",
      });
      setAnomalyResult(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در اجرای اسکن مغایرت هوشمند.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1100] flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col border-r border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-color)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">دستیار هوشمند امن (Secure RAG)</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                محدود به اسناد و پروژه‌های مجاز در سطح دسترسی شما
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-[var(--border-color)] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab("rag")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "rag"
                ? "bg-indigo-600 text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            پرسش‌گر تحلیلی
          </button>
          {canScanAnomalies && (
            <button
              type="button"
              onClick={() => setTab("anomalies")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === "anomalies"
                  ? "bg-indigo-600 text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <ScanSearch className="h-3.5 w-3.5" />
              اسکن مغایرت‌ها
            </button>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <AlertBox variant="error" title="خطا">
              {error}
            </AlertBox>
          )}

          {tab === "rag" && (
            <>
              <form onSubmit={handleAsk} className="space-y-3">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  پرسش تحلیلی یا جستجو در اسناد مجاز:
                </label>
                <textarea
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  rows={3}
                  placeholder="مثلاً: وضعیت پروژه‌های کشاورزی یا مغایرت‌های گزارش‌شده در محدوده من چیست؟"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "وضعیت کلی طرح‌ها، درصد پیشرفت کل و پروژه‌های عقب‌مانده چیست؟",
                    "وضعیت پروژه‌های فعال در محدوده من چیست؟",
                    "چه ریسک‌هایی در روستاهای کم‌آب وجود دارد؟",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuery(preset)}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  ارسال پرسش به دستیار امن
                </button>
              </form>

              {ragResult && (
                <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                      اطمینان مدل: {formatFaNumber(Math.round((ragResult.confidence || 0) * 100))}٪
                    </span>
                    {ragResult.blocked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                        <ShieldAlert className="h-3 w-3" /> مسدودشده امنیتی
                      </span>
                    )}
                    {ragResult.fallback_used && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        موتور پشتیبان
                      </span>
                    )}
                  </div>

                  <p className="whitespace-pre-line text-sm leading-7 text-[var(--text-primary)]">
                    {ragResult.answer}
                  </p>

                  {ragResult.analytics && (
                    <div className="space-y-3 rounded-xl border border-indigo-200 bg-[var(--bg-surface)] p-3 text-xs dark:border-indigo-900">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-[var(--bg-canvas)] p-2">
                          <div className="text-[10px] text-[var(--text-secondary)]">کل طرح‌ها</div>
                          <div className="mt-0.5 text-sm font-black">{formatFaNumber(ragResult.analytics.total_projects)}</div>
                        </div>
                        <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/40">
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-300">میانگین پیشرفت</div>
                          <div className="mt-0.5 text-sm font-black text-emerald-700 dark:text-emerald-300">
                            {formatFaNumber(ragResult.analytics.avg_progress_pct, 1)}٪
                          </div>
                        </div>
                        <div className="rounded-lg bg-rose-50 p-2 dark:bg-rose-950/40">
                          <div className="text-[10px] text-rose-700 dark:text-rose-300">نیازمند پیگیری</div>
                          <div className="mt-0.5 text-sm font-black text-rose-700 dark:text-rose-300">
                            {formatFaNumber(ragResult.analytics.delayed_count)}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span>نوار پیشرفت کلی سامانه (در محدوده مجاز)</span>
                          <span>{formatFaNumber(ragResult.analytics.avg_progress_pct, 1)}٪</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600"
                            style={{ width: `${Math.min(100, ragResult.analytics.avg_progress_pct)}%` }}
                          />
                        </div>
                      </div>

                      {ragResult.analytics.delayed_projects && ragResult.analytics.delayed_projects.length > 0 && (
                        <div className="space-y-1.5 border-t border-[var(--border-color)] pt-2">
                          <div className="font-bold text-rose-700 dark:text-rose-300">
                            پروژه‌های عقب‌مانده / نیازمند اصلاحیه:
                          </div>
                          {ragResult.analytics.delayed_projects.map((dp) => (
                            <div key={dp.id} className="space-y-1 rounded-lg bg-[var(--bg-canvas)] p-2">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="truncate font-bold">
                                  {dp.code} — {dp.title}
                                </span>
                                <span className="shrink-0 font-mono text-rose-600">
                                  {formatFaNumber(dp.progress_pct, 1)}٪ • {PROJECT_STATUS_LABELS[dp.status] || dp.status}
                                </span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-amber-500"
                                  style={{ width: `${Math.min(100, dp.progress_pct)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {ragResult.reasons && ragResult.reasons.length > 0 && (
                    <div className="space-y-1 border-t border-[var(--border-color)] pt-2.5">
                      <div className="text-[11px] font-bold text-[var(--text-secondary)]">استدلال و مستندات:</div>
                      <ul className="list-disc space-y-0.5 pr-4 text-xs text-[var(--text-secondary)]">
                        {ragResult.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {ragResult.sources && ragResult.sources.length > 0 && (
                    <div className="space-y-1 border-t border-[var(--border-color)] pt-2.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[var(--text-secondary)]">
                        <BookOpen className="h-3.5 w-3.5" /> منابع استنادشده:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ragResult.sources.map((src, i) => (
                          <span
                            key={i}
                            className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px]"
                          >
                            {String(src.title || src.type || "سند مجاز")}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {ragResult.uncertainty_warning && (
                    <AlertBox variant="warning" title="هشدار عدم قطعیت">
                      {ragResult.uncertainty_warning}
                    </AlertBox>
                  )}
                </div>
              )}
            </>
          )}

          {tab === "anomalies" && canScanAnomalies && (
            <div className="space-y-4">
              <p className="text-xs leading-6 text-[var(--text-secondary)]">
                این ابزار گزارش‌های میدانی در محدوده دسترسی شما را از نظر تطابق پیشرفت فیزیکی با هزینه مالی و
                انطباق مختصات GPS با موقعیت روستای هدف اسکن می‌کند.
              </p>
              <button
                type="button"
                onClick={handleScanAnomalies}
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
                اجرای اسکن هوشمند مغایرت
              </button>

              {anomalyResult && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-center">
                      <div className="text-[11px] text-[var(--text-secondary)]">گزارش‌های بررسی‌شده</div>
                      <div className="mt-1 text-lg font-extrabold">{formatFaNumber(anomalyResult.scanned_reports)}</div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-center">
                      <div className="text-[11px] text-[var(--text-secondary)]">ناهنجاری‌های یافت‌شده</div>
                      <div className="mt-1 text-lg font-extrabold text-amber-600">
                        {formatFaNumber(anomalyResult.anomalies_count)}
                      </div>
                    </div>
                  </div>

                  {anomalyResult.anomalies.length === 0 ? (
                    <AlertBox variant="success">مغایرت مشکوکی در گزارش‌های اخیر مشاهده نشد.</AlertBox>
                  ) : (
                    <div className="space-y-2">
                      {anomalyResult.anomalies.map((item, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/30"
                        >
                          <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-200">
                            <span className="flex items-center gap-1">
                              <AlertTriangle className="h-3.5 w-3.5" /> گزارش #{formatFaNumber(item.report_id)}
                            </span>
                            <span>پروژه #{formatFaNumber(item.project_id)}</span>
                          </div>
                          <p className="mt-1 text-amber-800 dark:text-amber-300">{item.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <AlertBox variant="ai" title="توصیه تصمیم‌گیری">
                    {anomalyResult.uncertainty_warning}
                  </AlertBox>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
