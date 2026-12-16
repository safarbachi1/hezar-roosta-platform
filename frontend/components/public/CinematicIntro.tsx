"use client";

import React, { useEffect, useState } from "react";
import { Globe2, MapPin, Sprout, X } from "lucide-react";

const STAGES = [
  {
    id: 0,
    badge: "مرحله ۱ • مدار زمین",
    title: "ورود از جو زمین به فلات ایران",
    subtitle: "پایش ماهواره‌ای و مکانی زیست‌بوم توسعه روستایی",
    icon: Globe2,
  },
  {
    id: 1,
    badge: "مرحله ۲ • نقشه جامع ایران",
    title: "۳۱ استان و ۹۹٬۳۱۷ آبادی و روستا",
    subtitle: "اتصال یکپارچه تقسیمات رسمی کشور به سامانه هزار روستا",
    icon: MapPin,
  },
  {
    id: 2,
    badge: "مرحله ۳ • استان تهران و کانون‌های اجرایی",
    title: "تمرکز بر کانون‌های مولد اقتصاد مردمی",
    subtitle: "شناسایی ظرفیت‌های کشاورزی، دامپروری، شیلات و گردشگری",
    icon: MapPin,
  },
  {
    id: 3,
    badge: "مرحله ۴ • روستای فعال کشاورزی",
    title: "تلاش مردم و بهره‌وری پایدار در مزرعه",
    subtitle: "خوش آمدید به درگاه شفافیت طرح هزار روستا",
    icon: Sprout,
  },
];

export function CinematicIntro({
  enabled,
  onComplete,
}: {
  enabled: boolean;
  onComplete: () => void;
}) {
  const [stage, setStage] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const t1 = window.setTimeout(() => setStage(1), 1050);
    const t2 = window.setTimeout(() => setStage(2), 2150);
    const t3 = window.setTimeout(() => setStage(3), 3250);
    const t4 = window.setTimeout(() => setFading(true), 4300);
    const t5 = window.setTimeout(() => onComplete(), 4850);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [enabled, onComplete]);

  if (!enabled) return null;

  const current = STAGES[stage] || STAGES[0];
  const Icon = current.icon;

  return (
    <div
      className={`fixed inset-0 z-[2000] flex flex-col items-center justify-center overflow-hidden bg-[#04120f] text-white transition-opacity duration-500 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Animated Starfield & Atmosphere */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.22)_0%,rgba(4,18,15,0.96)_65%)]" />
      <div
        className="pointer-events-none absolute h-[520px] w-[520px] rounded-full border border-emerald-400/20 transition-transform duration-1000"
        style={{ transform: `scale(${0.65 + stage * 0.35})` }}
      />
      <div
        className="pointer-events-none absolute h-[340px] w-[340px] rounded-full border border-amber-400/25 transition-transform duration-1000"
        style={{ transform: `scale(${0.7 + stage * 0.28})` }}
      />

      <button
        type="button"
        onClick={onComplete}
        className="absolute top-6 left-6 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
      >
        <X className="h-3.5 w-3.5" />
        رد کردن و ورود به سایت
      </button>

      {/* Visual Stage Canvas */}
      <div className="relative z-10 flex max-w-xl flex-col items-center px-6 text-center">
        <div className="relative mb-6 flex h-56 w-56 items-center justify-center">
          {stage === 0 && (
            <svg viewBox="0 0 220 220" className="h-52 w-52 animate-pulse">
              <defs>
                <radialGradient id="earthGrad" cx="40%" cy="35%" r="60%">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="55%" stopColor="#047857" />
                  <stop offset="100%" stopColor="#064e3b" />
                </radialGradient>
              </defs>
              <circle cx="110" cy="110" r="82" fill="url(#earthGrad)" stroke="#6ee7b7" strokeWidth="2" />
              <ellipse cx="110" cy="110" rx="82" ry="30" fill="none" stroke="#a7f3d0" strokeOpacity="0.4" />
              <ellipse cx="110" cy="110" rx="34" ry="82" fill="none" stroke="#a7f3d0" strokeOpacity="0.4" />
              <circle cx="122" cy="88" r="8" fill="#fbbf24" />
              <circle cx="122" cy="88" r="18" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="3 3" />
            </svg>
          )}

          {stage === 1 && (
            <svg viewBox="0 0 240 220" className="h-52 w-56">
              <path
                d="M45,65 L85,40 L135,45 L175,35 L205,70 L195,125 L210,165 L165,180 L120,165 L75,175 L50,130 Z"
                fill="#065f46"
                stroke="#34d399"
                strokeWidth="3"
              />
              {[
                [105, 85],
                [80, 75],
                [150, 75],
                [125, 125],
                [165, 145],
              ].map(([cx, cy], i) => (
                <g key={i}>
                  <circle cx={cx} cy={cy} r="5" fill="#fbbf24" />
                  <circle cx={cx} cy={cy} r="12" fill="none" stroke="#fbbf24" strokeOpacity="0.5" />
                </g>
              ))}
            </svg>
          )}

          {stage === 2 && (
            <svg viewBox="0 0 240 220" className="h-52 w-56">
              <circle cx="120" cy="110" r="84" fill="#064e3b" stroke="#fbbf24" strokeWidth="2.5" strokeDasharray="6 4" />
              <path d="M55,140 Q120,60 185,135" fill="none" stroke="#6ee7b7" strokeWidth="3" />
              <circle cx="120" cy="98" r="14" fill="#fbbf24" />
              <text x="120" y="135" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="bold">
                استان تهران و حومه
              </text>
            </svg>
          )}

          {stage === 3 && (
            <svg viewBox="0 0 260 220" className="h-52 w-64">
              <rect x="20" y="135" width="220" height="55" rx="14" fill="#065f46" />
              <path d="M35,140 Q130,105 225,140" fill="#10b981" opacity="0.65" />
              {/* Greenhouse */}
              <path d="M60,135 L60,102 Q90,78 120,102 L120,135 Z" fill="#a7f3d0" fillOpacity="0.3" stroke="#6ee7b7" strokeWidth="2.5" />
              {/* Crops & Sun */}
              <circle cx="205" cy="58" r="20" fill="#fbbf24" />
              {[145, 165, 185, 205].map((x) => (
                <g key={x}>
                  <line x1={x} y1="145" x2={x} y2="122" stroke="#34d399" strokeWidth="3" />
                  <circle cx={x} cy="120" r="5" fill="#4ade80" />
                </g>
              ))}
            </svg>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3.5 py-1 text-[11px] font-bold text-emerald-200">
          <Icon className="h-3.5 w-3.5 text-amber-300" />
          {current.badge}
        </span>
        <h2 className="mt-3 text-2xl font-black text-white sm:text-3xl">{current.title}</h2>
        <p className="mt-2 text-xs text-emerald-100/85 sm:text-sm">{current.subtitle}</p>

        {/* Stage Progress Dots */}
        <div className="mt-6 flex items-center gap-2">
          {STAGES.map((s) => (
            <span
              key={s.id}
              className={`h-2 rounded-full transition-all duration-300 ${
                stage === s.id ? "w-8 bg-amber-400" : stage > s.id ? "w-2.5 bg-emerald-400" : "w-2.5 bg-white/25"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
