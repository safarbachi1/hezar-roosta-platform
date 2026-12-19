"use client";

import React, { useState } from "react";
import { Camera, Film, Play, Sparkles } from "lucide-react";
import { SECTOR_LABELS } from "@/lib/persian";
import { Sector } from "@/lib/types";

interface MediaSlide {
  id: string;
  kind: "photo" | "video";
  title: string;
  caption: string;
  gradient: string;
  duration?: string;
}

const SECTOR_MEDIA: Record<Sector, MediaSlide[]> = {
  agriculture: [
    {
      id: "ag-1",
      kind: "photo",
      title: "سامانه آبیاری قطره‌ای هوشمند باغات",
      caption: "کاهش ۴۰ درصدی مصرف آب و پایش رطوبت خاک در روستای هدف",
      gradient: "from-emerald-700 via-teal-600 to-lime-600",
    },
    {
      id: "ag-2",
      kind: "video",
      title: "ویدئو گزارش میدانی سورتینگ و بسته‌بندی محصول",
      caption: "گزارش تصویری راه‌اندازی خط سورتینگ مکانیزه تعاونی روستا",
      gradient: "from-teal-800 via-emerald-700 to-sky-700",
      duration: "۰۲:۱۵",
    },
    {
      id: "ag-3",
      kind: "photo",
      title: "گلخانه هیدروپونیک و زنجیره فروش مستقیم",
      caption: "اتصال مستقیم به بازارهای استانی بدون واسطه",
      gradient: "from-green-800 via-emerald-600 to-teal-500",
    },
  ],
  livestock: [
    {
      id: "lv-1",
      kind: "photo",
      title: "واحد دامپروری نیمه‌صنعتی و اصلاح نژاد",
      caption: "بهبود بهره‌وری تولید شیر و امنیت غذایی منطقه",
      gradient: "from-amber-700 via-orange-600 to-yellow-600",
    },
    {
      id: "lv-2",
      kind: "video",
      title: "مستند میدانی مرکز جمع‌آوری و سردخانه لبنی",
      caption: "بازدید کارشناسان فنی و کمربسته روستا از خط فرآوری",
      gradient: "from-orange-800 via-amber-700 to-rose-700",
      duration: "۰۱:۴۸",
    },
  ],
  fisheries: [
    {
      id: "fs-1",
      kind: "photo",
      title: "مجتمع پرورش ماهی و هوادهی مکانیزه",
      caption: "بهره‌وری بالای منابع آبی و اشتغال‌زایی پایدار جوانان بومی",
      gradient: "from-sky-700 via-cyan-600 to-blue-700",
    },
    {
      id: "fs-2",
      kind: "video",
      title: "گزارش تصویری سردخانه و زنجیره تامین شیلات",
      caption: "عملیات صید، انجماد سریع و ارسال به بازارهای هدف",
      gradient: "from-blue-900 via-sky-700 to-teal-600",
      duration: "۰۳:۰۵",
    },
  ],
  tourism: [
    {
      id: "tr-1",
      kind: "photo",
      title: "اقامتگاه بوم‌گردی و احیای بافت تاریخی روستا",
      caption: "حفظ معماری بومی همزمان با ایجاد درآمد پایدار گردشگری",
      gradient: "from-violet-700 via-purple-600 to-fuchsia-600",
    },
    {
      id: "tr-2",
      kind: "video",
      title: "تور مجازی و گزارش میدانی کارگاه‌های صنایع‌دستی",
      caption: "معرفی تولیدات بومی زنان سرپرست خانوار و هنرمندان روستا",
      gradient: "from-indigo-800 via-violet-700 to-pink-600",
      duration: "۰۲:۴۰",
    },
  ],
};

const SECTOR_COVER_IMAGE: Record<Sector, string> = {
  agriculture: "/intro/village-real.jpg",
  livestock: "/intro/village-real.jpg",
  fisheries: "/intro/iran-satellite.jpg",
  tourism: "/intro/tehran-alborz.jpg",
};

export function ProjectCoverArt({
  sector,
  villageName,
  className = "h-40",
}: {
  sector: Sector;
  villageName?: string | null;
  className?: string;
}) {
  const imageSrc = SECTOR_COVER_IMAGE[sector] || "/intro/village-real.jpg";
  return (
    <div className={`relative overflow-hidden bg-slate-200 ${className}`}>
      <img
        src={imageSrc}
        alt={villageName ? `روستای ${villageName}` : SECTOR_LABELS[sector] || sector}
        className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-slate-950/35" />
      <div className="relative z-10 flex h-full flex-col justify-between p-3.5 text-white">
        <div className="flex items-center justify-between text-[10px] font-bold">
          <span className="rounded-full bg-slate-950/55 px-2.5 py-0.5 backdrop-blur-xs">
            {SECTOR_LABELS[sector] || sector}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/45 px-2 py-0.5 backdrop-blur-xs">
            <Camera className="h-3 w-3" /> گالری میدانی
          </span>
        </div>
        {villageName && (
          <div className="text-xs font-extrabold drop-shadow-sm">روستای {villageName}</div>
        )}
      </div>
    </div>
  );
}

export function ProjectMediaGallery({
  sector,
  projectTitle,
  villageName,
}: {
  sector: Sector;
  projectTitle: string;
  villageName?: string | null;
}) {
  const slides = SECTOR_MEDIA[sector] || SECTOR_MEDIA.agriculture;
  const [activeIdx, setActiveIdx] = useState(0);
  const [playingVideo, setPlayingVideo] = useState(false);
  const current = slides[activeIdx] || slides[0];

  return (
    <div className="space-y-3">
      <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br p-6 text-white shadow-lg ${current.gradient}`}>
        <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-20" viewBox="0 0 600 260" preserveAspectRatio="none">
          <path d="M0 210 Q 150 130 320 185 T 600 135 L 600 260 L 0 260 Z" fill="#ffffff" />
          <circle cx="510" cy="55" r="38" fill="#ffffff" opacity="0.35" />
        </svg>

        <div className="relative z-10 flex min-h-[160px] flex-col justify-between gap-4">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 font-bold backdrop-blur-xs">
              {current.kind === "video" ? <Film className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              {current.kind === "video" ? `ویدئو گزارش میدانی (${current.duration})` : "مستند تصویر میدانی"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold">
              <Sparkles className="h-3 w-3" /> {villageName ? `روستای ${villageName}` : projectTitle}
            </span>
          </div>

          {current.kind === "video" && (
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setPlayingVideo((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full bg-white/95 px-5 py-2.5 text-xs font-extrabold text-slate-900 shadow-xl transition hover:scale-105"
              >
                <Play className="h-4 w-4 fill-emerald-600 text-emerald-600" />
                {playingVideo ? "در حال پخش پیش‌نمایش میدانی..." : "پخش ویدئو گزارش پیشرفت"}
              </button>
            </div>
          )}

          <div>
            <div className="text-sm font-extrabold">{current.title}</div>
            <p className="mt-0.5 text-xs text-white/90">{current.caption}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {slides.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setActiveIdx(idx);
              setPlayingVideo(false);
            }}
            className={`rounded-xl border p-2 text-right text-[11px] transition ${
              idx === activeIdx
                ? "border-emerald-500 bg-emerald-50 font-bold dark:bg-emerald-950/30"
                : "border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            <div className="flex items-center gap-1">
              {s.kind === "video" ? <Film className="h-3 w-3 text-sky-600" /> : <Camera className="h-3 w-3 text-emerald-600" />}
              <span className="truncate">{s.title}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
