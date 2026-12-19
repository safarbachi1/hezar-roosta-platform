"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function CarouselOuterArrows({
  onScrollRight,
  onScrollLeft,
}: {
  onScrollRight: () => void;
  onScrollLeft: () => void;
}) {
  return (
    <>
      {/* Outer Right Arrow (scrolls toward start/right in RTL) */}
      <button
        type="button"
        onClick={onScrollRight}
        aria-label="اسکرول به راست"
        className="pointer-events-none absolute top-1/2 -right-5 z-20 hidden h-11 w-11 -translate-y-1/2 translate-x-2 scale-75 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 opacity-0 shadow-[0_8px_28px_rgba(15,23,42,0.18)] backdrop-blur-md transition-all duration-300 ease-out hover:!scale-110 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white group-hover/carousel:pointer-events-auto group-hover/carousel:translate-x-0 group-hover/carousel:scale-100 group-hover/carousel:opacity-100 md:flex xl:-right-14"
      >
        <ChevronRight className="h-5 w-5 stroke-[2.4]" />
      </button>

      {/* Outer Left Arrow (scrolls toward end/left in RTL) */}
      <button
        type="button"
        onClick={onScrollLeft}
        aria-label="اسکرول به چپ"
        className="pointer-events-none absolute top-1/2 -left-5 z-20 hidden h-11 w-11 -translate-y-1/2 -translate-x-2 scale-75 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 opacity-0 shadow-[0_8px_28px_rgba(15,23,42,0.18)] backdrop-blur-md transition-all duration-300 ease-out hover:!scale-110 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white group-hover/carousel:pointer-events-auto group-hover/carousel:translate-x-0 group-hover/carousel:scale-100 group-hover/carousel:opacity-100 md:flex xl:-left-14"
      >
        <ChevronLeft className="h-5 w-5 stroke-[2.4]" />
      </button>
    </>
  );
}
