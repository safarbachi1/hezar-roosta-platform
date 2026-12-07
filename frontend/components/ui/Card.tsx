"use client";

import React from "react";

export function Card({
  id,
  children,
  className = "",
  title,
  subtitle,
  action,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`print-break-inside-avoid rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-sm transition-colors ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] px-5 py-4">
          <div>
            {title && <h2 className="text-base font-bold text-[var(--text-primary)]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = "emerald",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  accent?: "emerald" | "sky" | "amber" | "violet" | "rose";
}) {
  const accentStyles: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    violet: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  };

  return (
    <div className="print-break-inside-avoid rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">{label}</div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">{value}</div>
          {hint && <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{hint}</div>}
        </div>
        {icon && <div className={`rounded-xl p-2.5 ${accentStyles[accent]}`}>{icon}</div>}
      </div>
    </div>
  );
}
