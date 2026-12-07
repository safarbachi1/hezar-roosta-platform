"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { API_BASE_URL, apiFetch, ApiError, getStoredToken } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  AI_BREAKDOWN_LABELS,
  DISCREPANCY_STATUS_LABELS,
  INSPECTION_STATUS_LABELS,
  PROJECT_ACTION_LABELS,
  PROJECT_STATUS_LABELS,
  REPORT_TYPE_LABELS,
  SEVERITY_LABELS,
  formatFaDate,
  formatFaNumber,
  formatRial,
} from "@/lib/persian";
import { Project, ProjectAiEvaluation, User as PlatformUser } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { ProjectLifecycleFlow } from "@/components/projects/ProjectLifecycleFlow";
import { AlertBox, ClassificationBadge, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

interface TransitionSpec {
  action: string;
  from: string[];
  roles: string[];
  needsReason?: boolean;
  tone: string;
}

const WORKFLOW_SPECS: TransitionSpec[] = [
  {
    action: "submit",
    from: ["draft", "revision_requested"],
    roles: ["company_pm", "company_ceo", "holding_admin", "holding_exec"],
    tone: "bg-sky-600 hover:bg-sky-700 text-white",
  },
  {
    action: "review",
    from: ["submitted"],
    roles: ["holding_exec", "holding_admin", "company_ceo", "supervisor"],
    tone: "bg-indigo-600 hover:bg-indigo-700 text-white",
  },
  {
    action: "approve",
    from: ["submitted", "under_review"],
    roles: ["holding_exec", "holding_admin", "company_ceo", "supervisor"],
    tone: "bg-emerald-600 hover:bg-emerald-700 text-white",
  },
  {
    action: "reject",
    from: ["submitted", "under_review"],
    roles: ["holding_exec", "holding_admin", "company_ceo"],
    needsReason: true,
    tone: "bg-rose-600 hover:bg-rose-700 text-white",
  },
  {
    action: "start",
    from: ["approved"],
    roles: ["company_pm", "company_ceo", "executor", "holding_admin", "holding_exec"],
    tone: "bg-emerald-600 hover:bg-emerald-700 text-white",
  },
  {
    action: "pause",
    from: ["in_progress"],
    roles: ["supervisor", "company_ceo", "holding_exec", "holding_admin"],
    tone: "bg-amber-600 hover:bg-amber-700 text-white",
  },
  {
    action: "resume",
    from: ["paused", "revision_requested"],
    roles: ["supervisor", "company_ceo", "holding_exec", "holding_admin"],
    tone: "bg-teal-600 hover:bg-teal-700 text-white",
  },
  {
    action: "request_revision",
    from: ["submitted", "under_review", "in_progress", "paused"],
    roles: ["supervisor", "company_ceo", "holding_exec", "holding_admin"],
    needsReason: true,
    tone: "bg-orange-600 hover:bg-orange-700 text-white",
  },
  {
    action: "complete",
    from: ["in_progress"],
    roles: ["supervisor", "company_ceo", "holding_exec", "holding_admin"],
    tone: "bg-emerald-700 hover:bg-emerald-800 text-white",
  },
];

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id;
  const { user, hasRole, canViewFinancials } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [usersList, setUsersList] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Transition state
  const [transitionReason, setTransitionReason] = useState("");
  const [transitioning, setTransitioning] = useState<string | null>(null);

  // AI Evaluate state
  const [aiEvaluating, setAiEvaluating] = useState(false);

  // Milestone Form
  const [msTitle, setMsTitle] = useState("");
  const [msWeight, setMsWeight] = useState("25");
  const [msTargetDate, setMsTargetDate] = useState("");

  // Report Form + File Upload
  const [repType, setRepType] = useState<"daily" | "periodic" | "milestone" | "final">("periodic");
  const [repMilestoneId, setRepMilestoneId] = useState("");
  const [repSummary, setRepSummary] = useState("");
  const [repProgress, setRepProgress] = useState("");
  const [repSpent, setRepSpent] = useState("0");
  const [repLat, setRepLat] = useState("");
  const [repLng, setRepLng] = useState("");
  const [uploadedUuids, setUploadedUuids] = useState<string[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Inspection Notes by reportId
  const [inspectNotes, setInspectNotes] = useState<Record<number, string>>({});
  const [inspectingId, setInspectingId] = useState<number | null>(null);

  // Discrepancy Form
  const [discTitle, setDiscTitle] = useState("");
  const [discDesc, setDiscDesc] = useState("");
  const [discSeverity, setDiscSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [discAssigneeId, setDiscAssigneeId] = useState("");
  const [discDueDate, setDiscDueDate] = useState("");

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<Project>(`/projects/${projectId}`);
      setProject(res.data);
      if (res.data.village) {
        setRepLat((prev) => prev || String(res.data.village?.lat || ""));
        setRepLng((prev) => prev || String(res.data.village?.lng || ""));
      }
      if (res.data.executor_id) {
        setDiscAssigneeId((prev) => prev || String(res.data.executor_id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری جزئیات پروژه.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadProject();
      apiFetch<PlatformUser[]>("/iam/users?per_page=50")
        .then((res) => setUsersList(res.data || []))
        .catch(() => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadProject]);

  const availableTransitions = useMemo(() => {
    if (!project || !user) return [];
    return WORKFLOW_SPECS.filter((spec) => {
      if (!spec.from.includes(project.status)) return false;
      const roleMatch = hasRole(spec.roles) || (spec.action === "submit" && project.manager_id === user.id);
      return roleMatch;
    });
  }, [project, user, hasRole]);

  async function handleTransition(spec: TransitionSpec) {
    if (!project) return;
    if (spec.needsReason && !transitionReason.trim()) {
      setError("برای رد طرح یا درخواست اصلاحیه، نوشتن دلیل الزامی است.");
      return;
    }
    setTransitioning(spec.action);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch<Project>(`/projects/${project.id}/transition`, {
        method: "POST",
        body: { action: spec.action, reason: transitionReason.trim() || null },
      });
      setTransitionReason("");
      setFeedback(`عملیات «${PROJECT_ACTION_LABELS[spec.action] || spec.action}» با موفقیت ثبت شد.`);
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تغییر وضعیت پروژه.");
    } finally {
      setTransitioning(null);
    }
  }

  async function handleAiEvaluate() {
    if (!project) return;
    setAiEvaluating(true);
    setError(null);
    try {
      await apiFetch<ProjectAiEvaluation>(`/projects/${project.id}/ai-evaluate`, {
        method: "POST",
      });
      setFeedback("ارزیابی هوشمند تناسب طرح با شناسنامه روستا انجام و نسخه‌گذاری شد.");
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در اجرای ارزیابی هوشمند AI.");
    } finally {
      setAiEvaluating(false);
    }
  }

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    try {
      await apiFetch(`/projects/${project.id}/milestones`, {
        method: "POST",
        body: {
          title: msTitle,
          weight_pct: Number(msWeight),
          target_date: msTargetDate || null,
        },
      });
      setMsTitle("");
      setFeedback("نقطه عطف جدید به پروژه اضافه شد.");
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت نقطه عطف.");
    }
  }

  async function handleMilestoneComplete(milestoneId: number) {
    try {
      await apiFetch(`/milestones/${milestoneId}`, {
        method: "PUT",
        body: { status: "completed", progress_pct: 100 },
      });
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در به‌روزرسانی نقطه عطف.");
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !project) return;
    setUploadingFile(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("entity_type", "project_report");
      formData.append("entity_id", String(project.id));
      formData.append("classification", project.classification);

      const res = await apiFetch<{ uuid: string; original_name: string }>("/files/upload", {
        method: "POST",
        body: formData,
      });
      setUploadedUuids((prev) => [...prev, res.data.uuid]);
      setFeedback(`فایل «${res.data.original_name}» با بررسی امنیتی آپلود شد.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در آپلود فایل.");
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setSubmittingReport(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/reports`, {
        method: "POST",
        body: {
          milestone_id: repMilestoneId ? Number(repMilestoneId) : null,
          report_type: repType,
          summary: repSummary,
          physical_progress: Number(repProgress),
          financial_spent: Number(repSpent),
          gps_lat: repLat ? Number(repLat) : null,
          gps_lng: repLng ? Number(repLng) : null,
          attachments: uploadedUuids,
        },
      });
      setRepSummary("");
      setRepProgress("");
      setUploadedUuids([]);
      setFeedback("گزارش میدانی ثبت و در صف بازرسی ناظر قرار گرفت.");
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت گزارش میدانی.");
    } finally {
      setSubmittingReport(false);
    }
  }

  async function handleInspectReport(
    reportId: number,
    decision: "approved" | "rejected" | "discrepancy" | "revision_requested"
  ) {
    setInspectingId(reportId);
    setError(null);
    try {
      await apiFetch(`/reports/${reportId}/inspect`, {
        method: "POST",
        body: {
          decision,
          notes: inspectNotes[reportId] || "",
        },
      });
      setFeedback(`نتیجه بازرسی گزارش #${formatFaNumber(reportId)} ثبت شد.`);
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بازرسی گزارش.");
    } finally {
      setInspectingId(null);
    }
  }

  async function handleCreateDiscrepancy(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/discrepancies`, {
        method: "POST",
        body: {
          assignee_id: Number(discAssigneeId),
          severity: discSeverity,
          title: discTitle,
          description: discDesc,
          due_date: discDueDate,
        },
      });
      setDiscTitle("");
      setDiscDesc("");
      setFeedback("مغایرت جدید با مسئول پیگیری و مهلت اقدام ثبت شد.");
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت مغایرت.");
    }
  }

  async function handleUpdateDiscrepancy(id: number, status: "in_progress" | "resolved" | "verified") {
    setError(null);
    try {
      await apiFetch(`/discrepancies/${id}`, {
        method: "PATCH",
        body: { status },
      });
      await loadProject();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تغییر وضعیت مغایرت.");
    }
  }

  async function handleDownloadFile(uuid: string) {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/files/${uuid}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError("دسترسی به فایل پیوست امکان‌پذیر نیست.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
  }

  const latestAi = project?.ai_evaluations?.[0];
  const isProjectExecutor = Boolean(project && user && project.executor_id === user.id);
  const canInspectRole = hasRole(["supervisor", "holding_exec", "holding_admin", "company_ceo"]);
  const canAddMilestone = hasRole(["holding_admin", "holding_exec", "company_ceo", "company_pm"]);
  const canAddDiscrepancy = hasRole(["supervisor", "holding_exec", "holding_admin", "company_ceo", "company_pm"]);

  return (
    <AppShell
      title={project ? project.title : "جزئیات عملیات پروژه"}
      subtitle={project ? `${project.code} • ${project.company?.name || ""} • روستای ${project.village?.name || ""}` : ""}
      actions={
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
        >
          <ArrowRight className="h-4 w-4" />
          بازگشت به پروژه‌ها
        </Link>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {loading || !project ? (
        <div className="flex justify-center py-14">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Overview + Workflow Actions */}
          <Card
            title="وضعیت چرخه عمر و کنترل حاکمیتی (Workflow & SoD)"
            subtitle={`نسخه رکورد: #${formatFaNumber(project.record_version)}`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SectorBadge sector={project.sector} />
                <StatusBadge status={project.status} />
                <ClassificationBadge classification={project.classification} />
              </div>
            }
          >
            <div className="space-y-4">
              <ProjectLifecycleFlow
                status={project.status}
                progressPct={project.progress_pct}
                histories={project.status_histories || []}
              />

              <p className="text-sm leading-7 text-[var(--text-primary)]">{project.objectives}</p>

              <div className="grid gap-3 rounded-2xl bg-[var(--bg-canvas)] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <span className="text-[var(--text-secondary)]">پیشرفت فیزیکی تاییدشده: </span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatFaNumber(project.progress_pct, 1)}٪
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">روستا و استان: </span>
                  <strong>
                    {project.village?.name} ({project.village?.province?.name})
                  </strong>
                </div>
                {canViewFinancials() && project.budget_rial !== undefined && (
                  <>
                    <div>
                      <span className="text-[var(--text-secondary)]">بودجه مصوب: </span>
                      <strong>{formatRial(project.budget_rial)}</strong>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">هزینه تاییدشده: </span>
                      <strong>{formatRial(project.spent_rial)}</strong>
                    </div>
                  </>
                )}
              </div>

              {project.requires_holding_approval && (
                <AlertBox variant="warning" title="پروژه بالای سقف بودجه شرکت تابعه">
                  این پروژه به‌دلیل بودجه بالاتر از سقف مصوب، نیازمند تصویب نهایی هیئت‌مدیره/مدیر هلدینگ است.
                </AlertBox>
              )}

              {isProjectExecutor && (
                <AlertBox variant="warning" title="قاعده تفکیک وظایف (Separation of Duties)">
                  شما به‌عنوان مجری این پروژه تعریف شده‌اید؛ بنابراین امکان تصویب نهایی پروژه یا تایید گزارش‌های خود
                  را ندارید.
                </AlertBox>
              )}

              {availableTransitions.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 p-4">
                  <div className="text-xs font-bold text-[var(--text-primary)]">عملیات تغییر وضعیت مجاز برای نقش شما:</div>
                  <input
                    type="text"
                    value={transitionReason}
                    onChange={(e) => setTransitionReason(e.target.value)}
                    placeholder="توضیح یا دلیل تغییر وضعیت (برای رد یا اصلاحیه اجباری است)..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                  <div className="flex flex-wrap gap-2">
                    {availableTransitions.map((spec) => {
                      const sodBlocked =
                        isProjectExecutor && ["approve", "complete"].includes(spec.action);
                      return (
                        <button
                          key={spec.action}
                          type="button"
                          disabled={sodBlocked || transitioning !== null}
                          onClick={() => handleTransition(spec)}
                          title={sodBlocked ? "نقض تفکیک وظایف: مجری مجاز به تصویب یا تکمیل نهایی نیست" : ""}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition disabled:cursor-not-allowed disabled:opacity-45 ${spec.tone}`}
                        >
                          {transitioning === spec.action && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {PROJECT_ACTION_LABELS[spec.action] || spec.action}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* AI Suitability Evaluation */}
          <Card
            title="ارزیابی هوشمند تناسب و امکان‌سنجی طرح (AI Evaluation)"
            subtitle="تطبیق پیشنهاد طرح با ظرفیت‌های زیست‌محیطی، آبی و اقتصادی روستای هدف"
            action={
              <button
                type="button"
                onClick={handleAiEvaluate}
                disabled={aiEvaluating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {aiEvaluating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                ارزیابی هوشمند AI
              </button>
            }
          >
            {latestAi ? (
              <div className="space-y-4">
                <AlertBox variant="ai" title="تأکید حاکمیتی: تصمیم نهایی با کاربر مجاز است">
                  تحلیل هوش مصنوعی صرفاً نقش پشتیبان تصمیم دارد. {latestAi.uncertainty_warning}
                </AlertBox>

                <div className="grid gap-4 md:grid-cols-4">
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-center dark:border-indigo-800 dark:bg-indigo-950/30">
                    <div className="text-xs text-indigo-700 dark:text-indigo-300">امتیاز تناسب طرح</div>
                    <div className="mt-1 text-3xl font-black text-indigo-900 dark:text-indigo-100">
                      {formatFaNumber(latestAi.score, 1)}
                    </div>
                    <div className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-300">
                      نسخه #{formatFaNumber(latestAi.version)} • اطمینان{" "}
                      {formatFaNumber(Math.round(latestAi.confidence * 100))}٪
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs md:col-span-3">
                    <div className="mb-2 font-bold">تفکیک شاخص‌های تناسب:</div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {Object.entries(latestAi.suitability_breakdown || {}).map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-[var(--bg-surface)] px-3 py-2">
                          <span className="text-[var(--text-secondary)]">{AI_BREAKDOWN_LABELS[k] || k}: </span>
                          <strong className="text-emerald-700 dark:text-emerald-400">{formatFaNumber(v, 1)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 text-xs md:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-800 dark:bg-emerald-950/20">
                    <div className="mb-1.5 font-bold text-emerald-800 dark:text-emerald-300">نقاط قوت</div>
                    <ul className="list-disc space-y-1 pr-4">
                      {(latestAi.strengths || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-800 dark:bg-amber-950/20">
                    <div className="mb-1.5 font-bold text-amber-800 dark:text-amber-300">نقاط ضعف</div>
                    <ul className="list-disc space-y-1 pr-4">
                      {(latestAi.weaknesses || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-800 dark:bg-rose-950/20">
                    <div className="mb-1.5 font-bold text-rose-800 dark:text-rose-300">ریسک‌ها</div>
                    <ul className="list-disc space-y-1 pr-4">
                      {(latestAi.risks || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 dark:border-sky-800 dark:bg-sky-950/20">
                    <div className="mb-1.5 font-bold text-sky-800 dark:text-sky-300">پیشنهادها</div>
                    <ul className="list-disc space-y-1 pr-4">
                      {(latestAi.recommendations || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                هنوز ارزیابی هوشمندی برای این پروژه ثبت نشده است. برای تحلیل تناسب طرح با روستای هدف روی دکمه «ارزیابی
                هوشمند AI» کلیک کنید.
              </p>
            )}
          </Card>

          {/* Milestones & Discrepancies */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="نقاط عطف پروژه (Milestones)">
              <div className="space-y-3">
                {(project.milestones || []).map((ms) => (
                  <div
                    key={ms.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold">{ms.title}</div>
                      <div className="mt-0.5 text-[var(--text-secondary)]">
                        وزن: {formatFaNumber(ms.weight_pct)}٪ • پیشرفت: {formatFaNumber(ms.progress_pct)}٪ • موعد:{" "}
                        {formatFaDate(ms.target_date)}
                      </div>
                    </div>
                    {ms.status !== "completed" ? (
                      <button
                        type="button"
                        onClick={() => handleMilestoneComplete(ms.id)}
                        className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        تکمیل شد
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" /> تکمیل
                      </span>
                    )}
                  </div>
                ))}

                {canAddMilestone && (
                  <form onSubmit={handleAddMilestone} className="space-y-2 border-t border-[var(--border-color)] pt-3 text-xs">
                    <div className="font-bold">افزودن نقطه عطف جدید</div>
                    <input
                      required
                      type="text"
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      placeholder="عنوان نقطه عطف..."
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        type="number"
                        min={0}
                        max={100}
                        value={msWeight}
                        onChange={(e) => setMsWeight(e.target.value)}
                        placeholder="وزن (٪)"
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                      />
                      <input
                        type="date"
                        value={msTargetDate}
                        onChange={(e) => setMsTargetDate(e.target.value)}
                        dir="ltr"
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 font-bold text-white hover:bg-slate-900"
                    >
                      <Plus className="h-3.5 w-3.5" /> افزودن نقطه عطف
                    </button>
                  </form>
                )}
              </div>
            </Card>

            <Card title="پیگیری مغایرت‌ها (Discrepancies)">
              <div className="space-y-3">
                {(project.discrepancies || []).length === 0 && (
                  <p className="text-xs text-[var(--text-secondary)]">مغایرتی برای این پروژه ثبت نشده است.</p>
                )}
                {(project.discrepancies || []).map((d) => {
                  const isAssignee = user?.id === d.assignee_id;
                  return (
                    <div
                      key={d.id}
                      className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/20"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1 font-bold text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="h-3.5 w-3.5" /> {d.title}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-slate-900">
                          {SEVERITY_LABELS[d.severity] || d.severity} • {DISCREPANCY_STATUS_LABELS[d.status] || d.status}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{d.description}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span>مهلت اقدام: {formatFaDate(d.due_date)}</span>
                        <div className="flex gap-1.5">
                          {d.status === "open" && (
                            <button
                              type="button"
                              onClick={() => handleUpdateDiscrepancy(d.id, "resolved")}
                              className="rounded-lg bg-sky-600 px-2.5 py-1 font-bold text-white"
                            >
                              اعلام رفع
                            </button>
                          )}
                          {d.status === "resolved" && !isAssignee && (
                            <button
                              type="button"
                              onClick={() => handleUpdateDiscrepancy(d.id, "verified")}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white"
                            >
                              تأیید نهایی ناظر
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {canAddDiscrepancy && (
                  <form onSubmit={handleCreateDiscrepancy} className="space-y-2 border-t border-[var(--border-color)] pt-3 text-xs">
                    <div className="font-bold">ثبت مغایرت جدید (الزاماً با مسئول و مهلت اقدام)</div>
                    <input
                      required
                      type="text"
                      value={discTitle}
                      onChange={(e) => setDiscTitle(e.target.value)}
                      placeholder="عنوان مغایرت..."
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    />
                    <textarea
                      required
                      rows={2}
                      value={discDesc}
                      onChange={(e) => setDiscDesc(e.target.value)}
                      placeholder="شرح دقیق مغایرت..."
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    />
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        value={discSeverity}
                        onChange={(e) => setDiscSeverity(e.target.value as typeof discSeverity)}
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2"
                      >
                        <option value="low">شدت کم</option>
                        <option value="medium">شدت متوسط</option>
                        <option value="high">شدت زیاد</option>
                        <option value="critical">بحرانی</option>
                      </select>
                      <select
                        required
                        value={discAssigneeId}
                        onChange={(e) => setDiscAssigneeId(e.target.value)}
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2"
                      >
                        <option value="">مسئول رفع...</option>
                        {usersList.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                        {project.executor_id && !usersList.some((u) => u.id === project.executor_id) && (
                          <option value={project.executor_id}>مجری پروژه (#{project.executor_id})</option>
                        )}
                      </select>
                      <input
                        required
                        type="date"
                        value={discDueDate}
                        onChange={(e) => setDiscDueDate(e.target.value)}
                        dir="ltr"
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-2 font-bold text-white hover:bg-amber-700"
                    >
                      <Plus className="h-3.5 w-3.5" /> ثبت مغایرت
                    </button>
                  </form>
                )}
              </div>
            </Card>
          </div>

          {/* Field Reports Submission + Supervisor Inspection */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5" title="ثبت گزارش پیشرفت میدانی و مالی" subtitle="با ثبت موقعیت GPS و پیوست مستندات">
              <form onSubmit={handleSubmitReport} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold">نوع گزارش</label>
                    <select
                      value={repType}
                      onChange={(e) => setRepType(e.target.value as typeof repType)}
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2"
                    >
                      <option value="daily">روزانه</option>
                      <option value="periodic">دوره‌ای</option>
                      <option value="milestone">نقطه عطف</option>
                      <option value="final">نهایی</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">نقطه عطف مرتبط</label>
                    <select
                      value={repMilestoneId}
                      onChange={(e) => setRepMilestoneId(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2"
                    >
                      <option value="">بدون نقطه عطف</option>
                      {(project.milestones || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">شرح عملیات انجام‌شده *</label>
                  <textarea
                    required
                    minLength={3}
                    rows={3}
                    value={repSummary}
                    onChange={(e) => setRepSummary(e.target.value)}
                    placeholder="جزئیات پیشرفت فنی و اقدامات میدانی..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold">پیشرفت فیزیکی تجمعی (٪) *</label>
                    <input
                      required
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={repProgress}
                      onChange={(e) => setRepProgress(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">هزینه این دوره (ریال) *</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={repSpent}
                      onChange={(e) => setRepSpent(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold">عرض جغرافیایی (GPS Lat)</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={repLat}
                      onChange={(e) => setRepLat(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">طول جغرافیایی (GPS Lng)</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={repLng}
                      onChange={(e) => setRepLng(e.target.value)}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-canvas)] p-3">
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-400">
                      <Upload className="h-4 w-4" />
                      {uploadingFile ? "در حال آپلود امن..." : "آپلود تصویر یا مستند PDF (مخزن خصوصی)"}
                    </span>
                    <input type="file" onChange={handleFileUpload} className="hidden" />
                  </label>
                  {uploadedUuids.length > 0 && (
                    <div className="mt-2 text-[11px] text-emerald-700">
                      {formatFaNumber(uploadedUuids.length)} فایل پیوست آماده ثبت است.
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submittingReport}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submittingReport && <Loader2 className="h-4 w-4 animate-spin" />}
                  ثبت گزارش میدانی
                </button>
              </form>
            </Card>

            <Card
              className="lg:col-span-7"
              title="گزارش‌های ثبت‌شده و پنل بازرسی ناظر"
              subtitle="تأیید گزارش فقط توسط ناظر یا مرجع مجاز غیر از مجری امکان‌پذیر است (SoD)"
            >
              <div className="space-y-4">
                {(project.reports || []).length === 0 && (
                  <p className="py-8 text-center text-xs text-[var(--text-secondary)]">هنوز گزارشی ثبت نشده است.</p>
                )}
                {(project.reports || []).map((rep) => {
                  const isOwnReport = user?.id === rep.submitted_by || isProjectExecutor;
                  const canInspectThis = canInspectRole && !isOwnReport && rep.inspection_status === "pending";
                  return (
                    <div
                      key={rep.id}
                      className="space-y-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-sky-600" />
                          <span className="font-bold">
                            {REPORT_TYPE_LABELS[rep.report_type] || rep.report_type} #{formatFaNumber(rep.id)}
                          </span>
                        </div>
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-bold">
                          {INSPECTION_STATUS_LABELS[rep.inspection_status] || rep.inspection_status}
                        </span>
                      </div>

                      <p className="leading-6 text-[var(--text-primary)]">{rep.summary}</p>

                      <div className="flex flex-wrap gap-4 text-[11px] text-[var(--text-secondary)]">
                        <span>
                          پیشرفت اعلام‌شده: <strong>{formatFaNumber(rep.physical_progress, 1)}٪</strong>
                        </span>
                        {canViewFinancials() && (
                          <span>
                            هزینه اعلام‌شده: <strong>{formatRial(rep.financial_spent)}</strong>
                          </span>
                        )}
                        {rep.gps_lat && rep.gps_lng && (
                          <span className="font-mono">
                            GPS: {rep.gps_lat}, {rep.gps_lng}
                          </span>
                        )}
                        <span>تاریخ: {formatFaDate(rep.recorded_at, true)}</span>
                      </div>

                      {rep.attachments && rep.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {rep.attachments.map((uuid) => (
                            <button
                              key={uuid}
                              type="button"
                              onClick={() => handleDownloadFile(uuid)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-sky-700 hover:bg-sky-50"
                            >
                              <Paperclip className="h-3 w-3" /> فایل پیوست
                            </button>
                          ))}
                        </div>
                      )}

                      {rep.inspector_notes && (
                        <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 text-[11px]">
                          <strong>یادداشت ناظر:</strong> {rep.inspector_notes}
                        </div>
                      )}

                      {rep.inspection_status === "pending" && isOwnReport && (
                        <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                          <ShieldAlert className="h-4 w-4 shrink-0" />
                          به‌دلیل تفکیک وظایف (SoD)، امکان بازرسی یا تأیید گزارش خودتان را ندارید.
                        </div>
                      )}

                      {canInspectThis && (
                        <div className="space-y-2 border-t border-[var(--border-color)] pt-3">
                          <input
                            type="text"
                            value={inspectNotes[rep.id] || ""}
                            onChange={(e) => setInspectNotes({ ...inspectNotes, [rep.id]: e.target.value })}
                            placeholder="یادداشت فنی ناظر..."
                            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={inspectingId === rep.id}
                              onClick={() => handleInspectReport(rep.id, "approved")}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                            >
                              تأیید و اعمال پیشرفت
                            </button>
                            <button
                              type="button"
                              disabled={inspectingId === rep.id}
                              onClick={() => handleInspectReport(rep.id, "revision_requested")}
                              className="rounded-lg bg-orange-600 px-3 py-1.5 font-bold text-white hover:bg-orange-700"
                            >
                              درخواست اصلاحیه
                            </button>
                            <button
                              type="button"
                              disabled={inspectingId === rep.id}
                              onClick={() => handleInspectReport(rep.id, "discrepancy")}
                              className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700"
                            >
                              علامت مغایرت
                            </button>
                            <button
                              type="button"
                              disabled={inspectingId === rep.id}
                              onClick={() => handleInspectReport(rep.id, "rejected")}
                              className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
                            >
                              رد گزارش
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Status History Timeline */}
          <Card title="تاریخچه تغییر وضعیت پروژه (Status History)">
            <div className="space-y-3">
              {(project.status_histories || []).map((h) => (
                <div key={h.id} className="flex items-start gap-3 text-xs">
                  <div className="mt-1 rounded-full bg-emerald-100 p-1.5 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        {PROJECT_ACTION_LABELS[h.action] || h.action}:{" "}
                        {h.from_status ? `${PROJECT_STATUS_LABELS[h.from_status] || h.from_status} ← ` : ""}
                        {PROJECT_STATUS_LABELS[h.to_status] || h.to_status}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {h.actor?.name || "سیستم"} • {formatFaDate(h.created_at, true)}
                      </span>
                    </div>
                    {h.reason && <p className="mt-1 text-[var(--text-secondary)]">{h.reason}</p>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
