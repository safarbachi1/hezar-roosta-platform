"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, X } from "lucide-react";

interface IntroStage {
  id: number;
  image: string;
  alt: string;
  label: string;
  altitude: string;
  coords: string;
  focusOrigin: string;
  targetPin?: { top: string; left: string; title: string };
}

const INTRO_STAGES: IntroStage[] = [
  {
    id: 0,
    image: "/intro/earth-space.jpg",
    alt: "نمای واقعی کره زمین از فضا",
    label: "مدار زمین",
    altitude: "۱۲٬۰۰۰ کیلومتر",
    coords: "32.42° N, 53.68° E",
    focusOrigin: "54% 44%",
    targetPin: { top: "44%", left: "54%", title: "فلات ایران" },
  },
  {
    id: 1,
    image: "/intro/iran-satellite.jpg",
    alt: "نقشه ماهواره‌ای واقعی ایران",
    label: "نقشه ماهواره‌ای ایران",
    altitude: "۱٬۸۰۰ کیلومتر",
    coords: "34.10° N, 52.40° E",
    focusOrigin: "47% 32%",
    targetPin: { top: "32%", left: "47%", title: "استان تهران و البرز" },
  },
  {
    id: 2,
    image: "/intro/tehran-alborz.jpg",
    alt: "نمای هوایی واقعی تهران و قله دماوند",
    label: "استان تهران و دامنه‌های البرز",
    altitude: "۴۵ کیلومتر",
    coords: "35.72° N, 51.38° E",
    focusOrigin: "60% 52%",
    targetPin: { top: "52%", left: "60%", title: "کانون روستایی البرز" },
  },
  {
    id: 3,
    image: "/intro/village-real.jpg",
    alt: "روستای واقعی ایرانی و فعالیت‌های کشاورزی",
    label: "قلب روستای فعال طرح هزار روستا",
    altitude: "۳۵ متر",
    coords: "35.81° N, 51.65° E",
    focusOrigin: "50% 50%",
  },
];

export function CinematicIntro({
  enabled,
  onComplete,
}: {
  enabled: boolean;
  onComplete: () => void;
}) {
  const [scene, setScene] = useState<number>(0);
  const [paused, setPaused] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!enabled || paused) return;

    if (scene < INTRO_STAGES.length - 1) {
      const duration = scene === 0 ? 1500 : 1650;
      const timer = window.setTimeout(() => {
        setScene((prev) => Math.min(prev + 1, INTRO_STAGES.length - 1));
      }, duration);
      return () => window.clearTimeout(timer);
    }

    const fadeTimer = window.setTimeout(() => setFading(true), 1900);
    const doneTimer = window.setTimeout(() => onComplete(), 2550);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [enabled, paused, scene, onComplete]);

  if (!enabled) return null;

  const current = INTRO_STAGES[scene] || INTRO_STAGES[0];

  return (
    <div
      className={`fixed inset-0 z-[2000] overflow-hidden bg-[#020611] text-white transition-opacity duration-700 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Photorealistic Fullscreen Camera-Zoom Layers */}
      {INTRO_STAGES.map((stage, idx) => {
        const isCurrent = idx === scene;
        const isPast = idx < scene;

        return (
          <div
            key={stage.id}
            style={{ transformOrigin: stage.focusOrigin }}
            className={`absolute inset-0 transition-all duration-[1400ms] ease-in-out ${
              isCurrent
                ? "z-10 scale-[1.08] opacity-100"
                : isPast
                  ? "pointer-events-none z-20 scale-[2.35] opacity-0"
                  : "pointer-events-none z-0 scale-95 opacity-0"
            }`}
          >
            <img
              src={stage.image}
              alt={stage.alt}
              className="h-full w-full object-cover select-none"
              draggable={false}
            />

            {/* Target Reticle Lock on Iran / Tehran / Valley */}
            {stage.targetPin && isCurrent && (
              <div
                style={{ top: stage.targetPin.top, left: stage.targetPin.left }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              >
                <span className="absolute -inset-6 animate-ping rounded-full border border-amber-300/60" />
                <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.95)]" />
                <span className="mt-2 block whitespace-nowrap rounded-full border border-white/25 bg-slate-950/65 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 backdrop-blur-md">
                  {stage.targetPin.title}
                </span>
              </div>
            )}
          </div>
        );
      })}

      {/* Cinematic Vignette Overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-20"
        style={{
          background:
            "radial-gradient(circle at center, transparent 48%, rgba(2, 6, 23, 0.72) 100%)",
        }}
      />

      {/* Top HUD: Brand + Live Altitude/Coords + Controls */}
      <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 p-4 sm:p-6">
        <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-slate-950/55 px-3.5 py-2 backdrop-blur-md">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
          <span className="text-xs font-extrabold sm:text-sm">طرح هزار روستا</span>
        </div>

        <div className="hidden items-center gap-4 rounded-2xl border border-white/15 bg-slate-950/55 px-4 py-2 text-xs backdrop-blur-md md:flex">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">ارتفاع:</span>
            <span className="font-bold text-amber-300 tabular-nums">{current.altitude}</span>
          </div>
          <span className="h-3.5 w-px bg-white/20" />
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">مختصات:</span>
            <span dir="ltr" className="font-medium text-sky-200 tabular-nums">
              {current.coords}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/55 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-slate-900/80"
          >
            {paused ? <Play className="h-3.5 w-3.5 text-amber-300" /> : <Pause className="h-3.5 w-3.5 text-amber-300" />}
            {paused ? "ادامه" : "توقف"}
          </button>
          <button
            type="button"
            onClick={onComplete}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/55 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-slate-900/80"
          >
            <X className="h-3.5 w-3.5" />
            ورود سریع به سامانه
          </button>
        </div>
      </div>

      {/* Bottom Minimal Stage Indicator & Interactive Step Dots */}
      <div className="fixed inset-x-0 bottom-5 z-30 flex flex-col items-center gap-2.5 px-4">
        <div className="rounded-full border border-white/15 bg-slate-950/60 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-md">
          {current.label}
          <span className="mx-2 text-white/30">•</span>
          <span className="text-amber-300 md:hidden">{current.altitude}</span>
          <span className="hidden text-emerald-300 md:inline">تصویر ماهواره‌ای و میدانی واقعی</span>
        </div>

        <div className="flex items-center gap-2">
          {INTRO_STAGES.map((stage, idx) => (
            <button
              key={stage.id}
              type="button"
              onClick={() => setScene(idx)}
              aria-label={stage.label}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === scene
                  ? "w-8 bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.8)]"
                  : "w-2 bg-white/40 hover:bg-white/70"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
