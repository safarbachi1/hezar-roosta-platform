"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  PERSIAN_MONTHS,
  PERSIAN_WEEKDAYS_SHORT,
  formatJalaliDisplay,
  getJalaliDayOfWeek,
  getJalaliMonthDays,
  gregorianToJalali,
  isoToJalali,
  jalaliToIso,
  toPersianDigits,
} from "@/lib/jalali";

export function JalaliDatePicker({
  value,
  onChange,
  placeholder = "انتخاب تاریخ شمسی...",
  className = "",
}: {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const now = new Date();
  const todayJ = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const initialJ = isoToJalali(value) || todayJ;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialJ.jy);
  const [viewMonth, setViewMonth] = useState(initialJ.jm);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const selectedJ = isoToJalali(value);
  const daysInMonth = getJalaliMonthDays(viewYear, viewMonth);
  const startOffset = getJalaliDayOfWeek(viewYear, viewMonth, 1);

  function prevMonth() {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDay(day: number) {
    onChange(jalaliToIso(viewYear, viewMonth, day));
    setOpen(false);
  }

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => {
            const cur = isoToJalali(value) || todayJ;
            setViewYear(cur.jy);
            setViewMonth(cur.jm);
            setOpen((v) => !v);
          }}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-right text-xs outline-none transition hover:border-emerald-500"
        >
          <span className={value ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}>
            {value ? formatJalaliDisplay(value) : placeholder}
          </span>
          <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="mr-1 rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            title="پاک کردن تاریخ"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute right-0 z-[1200] mt-1.5 w-68 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-xs shadow-2xl">
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]"
              title="ماه قبل"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="font-extrabold text-[var(--text-primary)]">
              {PERSIAN_MONTHS[viewMonth - 1]} {toPersianDigits(viewYear)}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]"
              title="ماه بعد"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[var(--text-secondary)]">
            {PERSIAN_WEEKDAYS_SHORT.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const isSelected =
                selectedJ && selectedJ.jy === viewYear && selectedJ.jm === viewMonth && selectedJ.jd === day;
              const isToday = todayJ.jy === viewYear && todayJ.jm === viewMonth && todayJ.jd === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    isSelected
                      ? "bg-emerald-600 text-white shadow-xs"
                      : isToday
                      ? "border border-sky-500 text-sky-700 dark:text-sky-300"
                      : "hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-color)] pt-2">
            <button
              type="button"
              onClick={() => {
                setViewYear(todayJ.jy);
                setViewMonth(todayJ.jm);
                onChange(jalaliToIso(todayJ.jy, todayJ.jm, todayJ.jd));
                setOpen(false);
              }}
              className="text-[11px] font-bold text-emerald-600 hover:underline"
            >
              انتخاب امروز
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] text-[var(--text-secondary)] hover:underline"
            >
              بستن
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
