"use client";

import React from "react";
import { formatFaNumber } from "@/lib/persian";

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

const DEFAULT_COLORS = ["#059669", "#0284c7", "#d97706", "#7c3aed", "#e11d48", "#0d9488"];

export function HorizontalBarChart({
  data,
  unit = "",
}: {
  data: ChartDatum[];
  unit?: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);

  if (data.length === 0) {
    return <div className="py-8 text-center text-xs text-[var(--text-secondary)]">داده‌ای برای نمایش وجود ندارد.</div>;
  }

  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const pct = Math.max(4, Math.round((item.value / max) * 100));
        const barColor = item.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
              <span className="font-bold text-[var(--text-secondary)]">
                {formatFaNumber(item.value)} {unit}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${pct}%`, backgroundColor: barColor }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DonutChart({
  data,
  centerLabel,
  centerValue,
}: {
  data: ChartDatum[];
  centerLabel?: string;
  centerValue?: string | number;
}) {
  const total = data.reduce((acc, d) => acc + Math.max(0, d.value), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  if (total === 0) {
    return <div className="py-8 text-center text-xs text-[var(--text-secondary)]">داده‌ای برای نمودار دایره‌ای ثبت نشده است.</div>;
  }

  const segments = data.reduce<Array<{ item: ChartDatum; dashLength: number; dashOffset: number; color: string }>>(
    (acc, item, idx) => {
      const prevEnd = acc.length > 0 ? acc[acc.length - 1].dashLength - acc[acc.length - 1].dashOffset : 0;
      const fraction = item.value / total;
      const dashLength = fraction * circumference;
      const color = item.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
      acc.push({ item, dashLength, dashOffset: -prevEnd, color });
      return acc;
    },
    []
  );

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-around">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={radius} fill="transparent" stroke="var(--bg-subtle)" strokeWidth="18" />
          {segments.map((seg) => (
            <circle
              key={seg.item.label}
              cx="70"
              cy="70"
              r={radius}
              fill="transparent"
              stroke={seg.color}
              strokeWidth="18"
              strokeDasharray={`${seg.dashLength} ${circumference}`}
              strokeDashoffset={seg.dashOffset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {centerValue !== undefined && (
            <span className="text-xl font-extrabold text-[var(--text-primary)]">{centerValue}</span>
          )}
          {centerLabel && <span className="text-[11px] text-[var(--text-secondary)]">{centerLabel}</span>}
        </div>
      </div>

      <div className="grid w-full max-w-xs gap-2">
        {data.map((item, idx) => {
          const color = item.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
          const pct = Math.round((item.value / total) * 100);
          return (
            <div key={item.label} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                <span className="text-[var(--text-primary)]">{item.label}</span>
              </div>
              <span className="font-semibold text-[var(--text-secondary)]">
                {formatFaNumber(item.value)} ({formatFaNumber(pct)}٪)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
