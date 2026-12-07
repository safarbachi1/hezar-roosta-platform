"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Briefcase, CheckCircle2, Loader2, TrendingUp } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { VERDICT_LABELS, formatFaDate, formatFaNumber, formatRial } from "@/lib/persian";
import { EffectivenessSummary, Project, ProjectEffectivenessResponse } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { DonutChart } from "@/components/ui/Charts";

export default function EffectivenessPage() {
  const { user, hasRole } = useAuth();
  const [summary, setSummary] = useState<EffectivenessSummary | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [detail, setDetail] = useState<ProjectEffectivenessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Baseline form
  const [bIncome, setBIncome] = useState("120000000");
  const [bJobs, setBJobs] = useState("5");
  const [bQty, setBQty] = useState("10");
  const [bUnit, setBUnit] = useState("ton_per_year");
  const [bNotes, setBNotes] = useState("");
  const [savingBaseline, setSavingBaseline] = useState(false);

  // Evaluation form
  const [eOutputs, setEOutputs] = useState("");
  const [eIncomeBefore, setEIncomeBefore] = useState("120000000");
  const [eIncomeAfter, setEIncomeAfter] = useState("240000000");
  const [eJobs, setEJobs] = useState("25");
  const [eMonths, setEMonths] = useState("6");
  const [eContinuity, setEContinuity] = useState("85");
  const [eDep, setEDep] = useState("20");
  const [eStakeholder, setEStakeholder] = useState("88");
  const [eVerdict, setEVerdict] = useState<"self_reliant" | "transitioning" | "dependent">("self_reliant");
  const [eNotes, setENotes] = useState("");
  const [savingEval, setSavingEval] = useState(false);

  const canSaveBaseline = hasRole(["holding_admin", "holding_exec", "company_ceo", "company_pm", "evaluator", "supervisor"]);
  const canEvaluate = hasRole(["evaluator", "supervisor", "holding_exec", "holding_admin"]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, prjRes] = await Promise.all([
        apiFetch<EffectivenessSummary>("/analytics/effectiveness-summary"),
        apiFetch<Project[]>("/projects?per_page=50"),
      ]);
      setSummary(sumRes.data);
      const list = prjRes.data || [];
      setProjects(list);
      if (list.length > 0 && !selectedProjectId) {
        const preferred = list.find((p) => p.status === "completed") || list[0];
        setSelectedProjectId(String(preferred.id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری شاخص‌های اثربخشی.");
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  const loadProjectEffectiveness = useCallback(async (pid: string) => {
    if (!pid) return;
    try {
      const res = await apiFetch<ProjectEffectivenessResponse>(`/projects/${pid}/effectiveness`);
      setDetail(res.data);
      if (res.data.baseline) {
        setEIncomeBefore(String(res.data.baseline.baseline_income_rial));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت ارزیابی پروژه.");
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadOverview]);

  useEffect(() => {
    if (!user || !selectedProjectId) return;
    const timer = window.setTimeout(() => {
      void loadProjectEffectiveness(selectedProjectId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, selectedProjectId, loadProjectEffectiveness]);

  async function handleSaveBaseline(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId) return;
    setSavingBaseline(true);
    setError(null);
    try {
      await apiFetch(`/projects/${selectedProjectId}/effectiveness/baseline`, {
        method: "POST",
        body: {
          baseline_income_rial: Number(bIncome),
          baseline_jobs: Number(bJobs),
          baseline_output_qty: Number(bQty),
          output_unit: bUnit,
          baseline_notes: bNotes,
        },
      });
      setFeedback("خط مبنای پیش از اجرای طرح با موفقیت ثبت شد.");
      await loadProjectEffectiveness(selectedProjectId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت خط مبنا.");
    } finally {
      setSavingBaseline(false);
    }
  }

  async function handleSaveEvaluation(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId) return;
    setSavingEval(true);
    setError(null);
    try {
      await apiFetch(`/projects/${selectedProjectId}/effectiveness/evaluations`, {
        method: "POST",
        body: {
          outputs_summary: eOutputs,
          income_before: Number(eIncomeBefore),
          income_after: Number(eIncomeAfter),
          jobs_created: Number(eJobs),
          continuity_months: Number(eMonths),
          continuity_score: Number(eContinuity),
          external_dependency_pct: Number(eDep),
          stakeholder_feedback_score: Number(eStakeholder),
          self_reliance_verdict: eVerdict,
          notes: eNotes,
        },
      });
      setEOutputs("");
      setENotes("");
      setFeedback("ارزیابی اثربخشی و خوداتکایی پایدار با موفقیت ثبت شد.");
      await Promise.all([loadOverview(), loadProjectEffectiveness(selectedProjectId)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت ارزیابی اثربخشی.");
    } finally {
      setSavingEval(false);
    }
  }

  const selectedProject = projects.find((p) => String(p.id) === selectedProjectId);
  const isExecutorOnSelected = Boolean(selectedProject && user && selectedProject.executor_id === user.id);

  return (
    <AppShell
      title="ارزیابی اثربخشی، پیامد اقتصادی و خوداتکایی پایدار"
      subtitle="مقایسه برونداد اجرایی با پیامد واقعی (درآمد خانوار، اشتغال پایدار، تداوم پس از اتمام و کاهش وابستگی بیرونی)"
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="طرح‌های ارزیابی‌شده"
          value={loading ? "..." : `${formatFaNumber(summary?.evaluated_projects)} از ${formatFaNumber(summary?.total_projects)}`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="کل اشتغال ایجادشده"
          value={loading ? "..." : `${formatFaNumber(summary?.total_jobs_created)} نفر`}
          icon={<Briefcase className="h-5 w-5" />}
          accent="sky"
        />
        <StatCard
          label="میانگین رشد درآمد خانوار"
          value={loading ? "..." : `${formatFaNumber(summary?.avg_income_growth_pct, 1)}٪`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="میانگین وابستگی بیرونی"
          value={loading ? "..." : `${formatFaNumber(summary?.avg_external_dependency_pct, 1)}٪`}
          hint={`${formatFaNumber(summary?.self_reliant_count)} طرح خوداتکا`}
          icon={<Award className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Verdict Breakdown + Project Selector */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="وضعیت خوداتکایی طرح‌ها" subtitle="تحلیل پایداری بدون وابستگی مالی مستمر">
          <DonutChart
            centerValue={formatFaNumber(summary?.evaluated_projects)}
            centerLabel="طرح ارزیابی‌شده"
            data={Object.entries(summary?.by_verdict || {}).map(([k, v]) => ({
              label: VERDICT_LABELS[k] || k,
              value: Number(v),
            }))}
          />
        </Card>

        <Card className="lg:col-span-2" title="انتخاب پروژه برای بررسی و ثبت ارزیابی">
          <div className="space-y-4 text-xs">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title} ({p.village?.name})
                </option>
              ))}
            </select>

            {detail?.baseline ? (
              <div className="grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:grid-cols-4 dark:border-emerald-800 dark:bg-emerald-950/20">
                <div>
                  <div className="text-[var(--text-secondary)]">درآمد خط مبنا</div>
                  <div className="mt-1 font-bold">{formatRial(detail.baseline.baseline_income_rial)}</div>
                </div>
                <div>
                  <div className="text-[var(--text-secondary)]">اشتغال خط مبنا</div>
                  <div className="mt-1 font-bold">{formatFaNumber(detail.baseline.baseline_jobs)} نفر</div>
                </div>
                <div>
                  <div className="text-[var(--text-secondary)]">تولید پایه</div>
                  <div className="mt-1 font-bold">
                    {formatFaNumber(detail.baseline.baseline_output_qty)} {detail.baseline.output_unit}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-secondary)]">آخرین رشد درآمد</div>
                  <div className="mt-1 font-extrabold text-emerald-700 dark:text-emerald-400">
                    {detail.computed_metrics.latest_income_growth_pct !== null
                      ? `${formatFaNumber(detail.computed_metrics.latest_income_growth_pct, 1)}٪`
                      : "ثبت نشده"}
                  </div>
                </div>
              </div>
            ) : (
              <AlertBox variant="warning">برای این پروژه هنوز خط مبنای پیش از اجرا ثبت نشده است.</AlertBox>
            )}

            {/* Past Evaluations */}
            <div className="space-y-2.5">
              <div className="font-bold text-[var(--text-primary)]">سوابق ارزیابی دوره‌ای:</div>
              {(detail?.evaluations || []).length === 0 ? (
                <p className="text-[var(--text-secondary)]">ارزیابی پیامد ثبت نشده است.</p>
              ) : (
                detail?.evaluations.map((ev) => (
                  <div
                    key={ev.id}
                    className="space-y-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {VERDICT_LABELS[ev.self_reliance_verdict] || ev.self_reliance_verdict}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        ارزیاب: {ev.evaluator?.name || "—"} • {formatFaDate(ev.evaluated_at)}
                      </span>
                    </div>
                    <p>{ev.outputs_summary}</p>
                    <div className="flex flex-wrap gap-4 text-[11px] text-[var(--text-secondary)]">
                      <span>درآمد قبل: {formatRial(ev.income_before)}</span>
                      <span>درآمد بعد: {formatRial(ev.income_after)}</span>
                      <span>اشتغال: {formatFaNumber(ev.jobs_created)} نفر</span>
                      <span>تداوم: {formatFaNumber(ev.continuity_months)} ماه</span>
                      <span>وابستگی بیرونی: {formatFaNumber(ev.external_dependency_pct)}٪</span>
                      <span>رضایت ذی‌نفعان: {formatFaNumber(ev.stakeholder_feedback_score)}/۱۰۰</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Forms: Baseline + Periodic Evaluation */}
      <div className="grid gap-6 lg:grid-cols-2">
        {canSaveBaseline && (
          <Card title="ثبت یا به‌روزرسانی خط مبنا (Baseline)" subtitle="وضعیت اقتصادی پیش از شروع پروژه">
            <form onSubmit={handleSaveBaseline} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">درآمد پایه سالانه (ریال)</label>
                  <input
                    required
                    type="number"
                    value={bIncome}
                    onChange={(e) => setBIncome(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">تعداد شاغلین پایه</label>
                  <input
                    required
                    type="number"
                    value={bJobs}
                    onChange={(e) => setBJobs(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">مقدار تولید پایه</label>
                  <input
                    required
                    type="number"
                    step="0.1"
                    value={bQty}
                    onChange={(e) => setBQty(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">واحد سنجش</label>
                  <input
                    required
                    type="text"
                    value={bUnit}
                    onChange={(e) => setBUnit(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={bNotes}
                onChange={(e) => setBNotes(e.target.value)}
                placeholder="توضیحات خط مبنا..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              />
              <button
                type="submit"
                disabled={savingBaseline}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 font-bold text-white hover:bg-slate-900"
              >
                {savingBaseline && <Loader2 className="h-4 w-4 animate-spin" />}
                ذخیره خط مبنا
              </button>
            </form>
          </Card>
        )}

        {canEvaluate && (
          <Card title="ثبت ارزیابی دوره‌ای پیامد و خوداتکایی" subtitle="مختص ارزیاب اثربخشی، ناظر یا مدیران هلدینگ (با رعایت SoD)">
            {isExecutorOnSelected ? (
              <AlertBox variant="warning">
                به‌دلیل اصل تفکیک وظایف (SoD)، مجری پروژه نمی‌تواند ارزیابی اثربخشی پروژه خود را ثبت کند.
              </AlertBox>
            ) : (
              <form onSubmit={handleSaveEvaluation} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold">خلاصه برونداد و پیامد محقق‌شده *</label>
                  <textarea
                    required
                    rows={2}
                    value={eOutputs}
                    onChange={(e) => setEOutputs(e.target.value)}
                    placeholder="مثلاً: راه‌اندازی فروش مستقیم محصول و اشتغال‌زایی پایدار..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold">درآمد قبل (ریال)</label>
                    <input
                      required
                      type="number"
                      value={eIncomeBefore}
                      onChange={(e) => setEIncomeBefore(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">درآمد بعد (ریال)</label>
                    <input
                      required
                      type="number"
                      value={eIncomeAfter}
                      onChange={(e) => setEIncomeAfter(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">اشتغال ایجادشده (نفر)</label>
                    <input
                      required
                      type="number"
                      value={eJobs}
                      onChange={(e) => setEJobs(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">تداوم پس از اتمام (ماه)</label>
                    <input
                      type="number"
                      value={eMonths}
                      onChange={(e) => setEMonths(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">امتیاز تداوم (۰-۱۰۰)</label>
                    <input
                      required
                      type="number"
                      min={0}
                      max={100}
                      value={eContinuity}
                      onChange={(e) => setEContinuity(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">وابستگی بیرونی (٪)</label>
                    <input
                      required
                      type="number"
                      min={0}
                      max={100}
                      value={eDep}
                      onChange={(e) => setEDep(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold">امتیاز نظر ذی‌نفعان (۰-۱۰۰)</label>
                    <input
                      required
                      type="number"
                      min={0}
                      max={100}
                      value={eStakeholder}
                      onChange={(e) => setEStakeholder(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">قضاوت نهایی خوداتکایی</label>
                    <select
                      value={eVerdict}
                      onChange={(e) => setEVerdict(e.target.value as typeof eVerdict)}
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <option value="self_reliant">خوداتکا و پایدار</option>
                      <option value="transitioning">در حال گذار</option>
                      <option value="dependent">وابسته به حمایت بیرونی</option>
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={eNotes}
                  onChange={(e) => setENotes(e.target.value)}
                  placeholder="جمع‌بندی و توصیه‌های ارزیاب..."
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={savingEval}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingEval && <Loader2 className="h-4 w-4 animate-spin" />}
                  ثبت ارزیابی اثربخشی
                </button>
              </form>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
