"use client";

import React from "react";
import { AlertTriangle, Info, ShieldAlert, Sparkles } from "lucide-react";
import {
  CLASSIFICATION_LABELS,
  PROJECT_STATUS_LABELS,
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
} from "@/lib/persian";

export function DemoBanner({
  show = true,
  message = "داده‌های نمایشی با برچسب «داده آزمایشی (Demo)» جهت ارزیابی و پیش‌نمایش سامانه ارائه شده‌اند.",
}: {
  show?: boolean;
  message?: string;
}) {
  if (!show) return null;
  return (
    <div className="no-print flex items-center gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50/90 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
      <Info className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <span className="inline-flex items-center rounded-md bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-950 dark:bg-amber-500/20 dark:text-amber-200">
        داده آزمایشی (Demo)
      </span>
      <span>{message}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    draft: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    submitted: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    under_review: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    approved: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
    in_progress: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    paused: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    revision_requested: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    rejected: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    completed: "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950",
    selected: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    shortlisted: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    candidate: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };

  const label = PROJECT_STATUS_LABELS[status] || SELECTION_STATUS_LABELS[status] || status;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[status] || styles.draft
      }`}
    >
      {label}
    </span>
  );
}

export function SectorBadge({ sector }: { sector: string }) {
  const styles: Record<string, string> = {
    agriculture: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    livestock: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    fisheries: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
    tourism: "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  };
  return (
    <span
      className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-medium ${
        styles[sector] || "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {SECTOR_LABELS[sector] || sector}
    </span>
  );
}

export function ClassificationBadge({ classification }: { classification?: string }) {
  if (!classification) return null;
  const styles: Record<string, string> = {
    public: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300",
    internal: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
    confidential: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${styles[classification] || styles.internal}`}>
      {classification === "confidential" && <ShieldAlert className="h-3 w-3" />}
      {CLASSIFICATION_LABELS[classification] || classification}
    </span>
  );
}

export function AlertBox({
  variant = "info",
  title,
  children,
}: {
  variant?: "info" | "error" | "warning" | "success" | "ai";
  title?: string;
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    info: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200",
    error: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200",
    warning: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
    ai: "border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-100",
  };

  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${styles[variant]}`}>
      <div className="flex items-start gap-2.5">
        {variant === "ai" ? (
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 opacity-80" />
        )}
        <div className="space-y-1">
          {title && <div className="font-bold">{title}</div>}
          <div className="text-xs leading-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
