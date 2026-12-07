"use client";

import React from "react";
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Hammer,
  PauseCircle,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { PROJECT_STATUS_LABELS, formatFaDate } from "@/lib/persian";
import { ProjectStatus, ProjectStatusHistory } from "@/lib/types";

interface FlowStage {
  key: string;
  title: string;
  owner: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STAGES: FlowStage[] = [
  { key: "draft", title: "۱. ثبت پیشنهاد", owner: "شرکت تابعه", icon: FilePlus2 },
  { key: "submitted", title: "۲. ارزیابی هوشمند و ارجاع", owner: "موتور AI + دبیرخانه", icon: Bot },
  { key: "under_review", title: "۳. بررسی فنی و کمربسته", owner: "ناظر / راهبر روستا", icon: ClipboardCheck },
  { key: "approved", title: "۴. تصویب و تخصیص منابع", owner: "شرکت / هلدینگ", icon: ShieldCheck },
  { key: "in_progress", title: "۵. عملیات و گزارش میدانی", owner: "مجری + نظارت", icon: Hammer },
  { key: "completed", title: "۶. تحویل و پایش خوداتکایی", owner: "ارزیاب اثربخشی", icon: TrendingUp },
];

const STATUS_TO_STAGE_INDEX: Record<ProjectStatus, number> = {
  draft: 0,
  submitted: 1,
  under_review: 2,
  revision_requested: 2,
  approved: 3,
  in_progress: 4,
  paused: 4,
  completed: 5,
  rejected: 2,
};

export function ProjectLifecycleFlow({
  status,
  progressPct,
  histories = [],
  compact = false,
}: {
  status: ProjectStatus;
  progressPct?: number;
  histories?: ProjectStatusHistory[];
  compact?: boolean;
}) {
  const activeIndex = STATUS_TO_STAGE_INDEX[status] ?? 0;
  const isPaused = status === "paused";
  const isRevision = status === "revision_requested";
  const isRejected = status === "rejected";
  const flowPct = status === "completed" ? 100 : Math.round(((activeIndex + 0.5) / STAGES.length) * 100);

  return (
    <div className="space-y-4">
      {/* Animated Flow Track */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
          <span>مسیر جریان بررسی و اجرای پرونده</span>
          <span className="text-emerald-700 dark:text-emerald-400">{STAGES[activeIndex]?.title}</span>
        </div>
        <div className="relative h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-l from-emerald-500 via-sky-500 to-teal-400 transition-all duration-700"
            style={{ width: `${flowPct}%` }}
          />
        </div>
      </div>
      {(isPaused || isRevision || isRejected) && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            isRejected
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
              : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          }`}
        >
          {isRejected ? (
            <XCircle className="h-4 w-4 shrink-0" />
          ) : isPaused ? (
            <PauseCircle className="h-4 w-4 shrink-0" />
          ) : (
            <RotateCcw className="h-4 w-4 shrink-0" />
          )}
          <span>
            وضعیت ویژه پرونده: <strong>{PROJECT_STATUS_LABELS[status]}</strong> — این مرحله تا رفع مورد یا تصمیم مجاز
            متوقف/بازگشتی است.
          </span>
        </div>
      )}

      <div className={`grid gap-2.5 ${compact ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-6"}`}>
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isDone = !isRejected && (idx < activeIndex || (status === "completed" && idx === 5));
          const isCurrent = idx === activeIndex && status !== "completed";

          return (
            <div
              key={stage.key}
              className={`relative rounded-2xl border p-3 transition-all ${
                isDone
                  ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                  : isCurrent
                  ? "border-sky-400 bg-sky-50/80 shadow-md ring-2 ring-sky-400/25 dark:border-sky-600 dark:bg-sky-950/40"
                  : "border-[var(--border-color)] bg-[var(--bg-canvas)] opacity-75"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    isDone
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                      ? "bg-sky-600 text-white animate-pulse"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </div>
                {isCurrent && (
                  <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    مرحله فعلی
                  </span>
                )}
                {isDone && (
                  <span className="rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    انجام‌شده
                  </span>
                )}
              </div>
              <div className="mt-2.5 text-xs font-extrabold text-[var(--text-primary)]">{stage.title}</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">مسئول: {stage.owner}</div>
              {idx === 4 && progressPct !== undefined && (
                <div className="mt-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-sky-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!compact && histories.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
          <div className="mb-2 text-xs font-bold text-[var(--text-secondary)]">ردیابی زمانی مراحل بررسی پرونده:</div>
          <div className="flex flex-wrap gap-2">
            {histories.slice(0, 6).map((h) => (
              <div
                key={h.id}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px]"
              >
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {PROJECT_STATUS_LABELS[h.to_status] || h.to_status}
                </span>
                {h.actor?.name && <span className="text-[var(--text-secondary)]">({h.actor.name})</span>}
                <span className="text-[10px] text-[var(--text-secondary)]">{formatFaDate(h.created_at, true)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
