"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function CarouselOuterArrows({
  onScrollRight,
  onScrollLeft,
  hideDelayMs = 3000,
}: {
  onScrollRight: () => void;
  onScrollLeft: () => void;
  hideDelayMs?: number;
}) {
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);

  const show = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setVisible(true);
  };

  const scheduleHide = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setVisible(false);
      timerRef.current = null;
    }, hideDelayMs);
  };

  useEffect(() => {
    const parent = anchorRef.current?.parentElement;
    if (!parent) return;

    parent.addEventListener("mouseenter", show);
    parent.addEventListener("mouseleave", scheduleHide);
    return () => {
      parent.removeEventListener("mouseenter", show);
      parent.removeEventListener("mouseleave", scheduleHide);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hideDelayMs]);

  const baseCls =
    "absolute top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-[0_8px_28px_rgba(15,23,42,0.18)] backdrop-blur-md transition-all duration-300 ease-out hover:!scale-110 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white md:flex";

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />

      {/* Outer Right Arrow (scrolls toward start/right in RTL) */}
      <button
        type="button"
        onClick={onScrollRight}
        onMouseEnter={show}
        onMouseLeave={scheduleHide}
        aria-label="اسکرول به راست"
        className={`${baseCls} -right-5 xl:-right-14 ${
          visible
            ? "pointer-events-auto translate-x-0 scale-100 opacity-100"
            : "pointer-events-none translate-x-2 scale-75 opacity-0"
        }`}
      >
        <ChevronRight className="h-5 w-5 stroke-[2.4]" />
      </button>

      {/* Outer Left Arrow (scrolls toward end/left in RTL) */}
      <button
        type="button"
        onClick={onScrollLeft}
        onMouseEnter={show}
        onMouseLeave={scheduleHide}
        aria-label="اسکرول به چپ"
        className={`${baseCls} -left-5 xl:-left-14 ${
          visible
            ? "pointer-events-auto translate-x-0 scale-100 opacity-100"
            : "pointer-events-none -translate-x-2 scale-75 opacity-0"
        }`}
      >
        <ChevronLeft className="h-5 w-5 stroke-[2.4]" />
      </button>
    </>
  );
}
