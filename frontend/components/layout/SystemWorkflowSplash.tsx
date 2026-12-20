"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  Bot,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileCheck2,
  Fish,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sprout,
  TentTree,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { formatFaNumber } from "@/lib/persian";

interface SplashScene {
  id: number;
  badge: string;
  title: string;
  subtitle: string;
  durationMs: number;
}

const SCENES: SplashScene[] = [
  {
    id: 0,
    badge: "گام ۱ از ۹",
    title: "روستا، اهالی و عناصر پایه",
    subtitle: "نقطه شروع طرح هزار روستا؛ شناسایی اهالی، منابع آب، زمین، مشاغل خرد و ظرفیت‌های بومی هر روستا.",
    durationMs: 6200,
  },
  {
    id: 1,
    badge: "گام ۲ از ۹",
    title: "انتخاب و معرفی روستا توسط نماینده استان",
    subtitle: "نماینده استان، روستاهای هدف را از نقشه و تقسیمات رسمی انتخاب کرده و برای بررسی به مرکز ارسال می‌کند.",
    durationMs: 6200,
  },
  {
    id: 2,
    badge: "گام ۳ از ۹",
    title: "انتساب راهبر (کمربسته) به منطقه و روستاها",
    subtitle: "مدیر سامانه یا مرکز، راهبر (کمربسته) منطقه را با محدوده دسترسی چندروستایی (ABAC) منصوب می‌کند.",
    durationMs: 6400,
  },
  {
    id: 3,
    badge: "گام ۴ از ۹",
    title: "تعریف و ارسال شاخص‌های ۱۰۰ امتیازی شرکت‌ها",
    subtitle: "شرکت‌های کشاورزی، دامپروری، شیلات و گردشگری شاخص‌های استاندارد خود را در اختیار راهبر (کمربسته) قرار می‌دهند.",
    durationMs: 6500,
  },
  {
    id: 4,
    badge: "گام ۵ از ۹",
    title: "بازدید میدانی و تشکیل شناسنامه عمومی",
    subtitle: "راهبر (کمربسته) در روستا حاضر می‌شود، داده‌های میدانی را ثبت می‌کند و پس از تأیید حداقلیات شرکت وارد فاز بعد می‌شود.",
    durationMs: 6500,
  },
  {
    id: 5,
    badge: "گام ۶ از ۹",
    title: "شناسنامه خاص با دانای روستا و تحلیل AI",
    subtitle: "با مشارکت خبره و دانای محلی، شناسنامه خاص تکمیل شده و امتیاز انسانی در کنار تحلیل هوش مصنوعی مقایسه می‌شود.",
    durationMs: 6600,
  },
  {
    id: 6,
    badge: "گام ۷ از ۹",
    title: "فرصت‌های سرمایه‌گذاری و تصویب طرح",
    subtitle: "فرصت‌های تأییدشده در درگاه عمومی منتشر شده و طرح‌های منتخب پس از بررسی ظرفیت، تصویب و بودجه‌بندی می‌شوند.",
    durationMs: 6400,
  },
  {
    id: 7,
    badge: "گام ۸ از ۹",
    title: "اجرای عملیات، معرفی عناصر و نمره‌دهی",
    subtitle: "در طول اجرا، واحدها و افراد واجد شرایط برای تسهیلات معرفی می‌شوند و راهبر (کمربسته) پیشرفت را راهبری و نمره‌دهی می‌کند.",
    durationMs: 6600,
  },
  {
    id: 8,
    badge: "گام ۹ از ۹",
    title: "پایش اثربخشی و خوداتکایی پایدار روستا",
    subtitle: "اشتغال، رشد درآمد و کاهش وابستگی بیرونی پایش می‌شود تا روستا به خوداتکایی کامل برسد و در بخش «برترین‌ها» بدرخشد.",
    durationMs: 6600,
  },
];

const TOTAL_MS = SCENES.reduce((s, sc) => s + sc.durationMs, 0);

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${formatFaNumber(m)}:${formatFaNumber(s).padStart(2, "۰")}`;
}

function VillageBackdrop() {
  return (
    <svg
      viewBox="0 0 900 380"
      preserveAspectRatio="xMidYMax slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="spSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#082f49" />
          <stop offset="55%" stopColor="#064e3b" />
          <stop offset="100%" stopColor="#022c22" />
        </linearGradient>
        <linearGradient id="spSun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect width="900" height="380" fill="url(#spSky)" />
      {/* Soft Glow */}
      <circle cx="760" cy="70" r="68" fill="#fbbf24" opacity="0.12" />
      <circle cx="760" cy="70" r="32" fill="url(#spSun)" opacity="0.88" />
      {/* Stars */}
      <circle cx="120" cy="50" r="1.8" fill="#e2e8f0" opacity="0.55" />
      <circle cx="290" cy="36" r="1.5" fill="#fde68a" opacity="0.6" />
      <circle cx="520" cy="64" r="1.6" fill="#a7f3d0" opacity="0.55" />
      <circle cx="640" cy="40" r="1.4" fill="#f8fafc" opacity="0.5" />
      {/* Hills */}
      <path d="M0 300 Q190 220 380 278 T760 250 T900 280 L900 380 L0 380 Z" fill="#047857" opacity="0.45" />
      <path d="M0 322 Q240 270 460 310 T900 296 L900 380 L0 380 Z" fill="#059669" opacity="0.55" />
      {/* Subtle Village Silhouette on bottom */}
      <g transform="translate(365, 266)" opacity="0.32">
        <rect x="0" y="28" width="38" height="30" rx="3" fill="#ecfdf5" />
        <polygon points="-5,30 19,10 43,30" fill="#fbbf24" />
        <rect x="52" y="18" width="52" height="40" rx="3" fill="#ecfdf5" />
        <polygon points="46,20 78,0 110,20" fill="#34d399" />
        <rect x="118" y="30" width="38" height="28" rx="3" fill="#ecfdf5" />
        <polygon points="113,32 137,12 161,32" fill="#fbbf24" />
      </g>
    </svg>
  );
}

function SceneStage({ sceneId }: { sceneId: number }) {
  // All cards are pure HTML/Tailwind inside a centered RTL flex/grid stage => ZERO jumping, ZERO clipping!
  if (sceneId === 0) {
    return (
      <div className="hr-scene-fade flex flex-col items-center gap-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-950/70 px-4 py-1.5 text-xs font-extrabold text-emerald-200">
          <Users className="h-4 w-4 text-amber-300" />
          نقطه شروع طرح هزار روستا
        </div>
        <div className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "اهالی و نیروی کار", icon: Users, color: "border-emerald-400/60 bg-emerald-900/65 text-emerald-200" },
            { label: "کشاورزی و منابع آب", icon: Sprout, color: "border-lime-400/60 bg-lime-950/60 text-lime-200" },
            { label: "شیلات و دامپروری", icon: Fish, color: "border-sky-400/60 bg-sky-950/65 text-sky-200" },
            { label: "بوم‌گردی و گردشگری", icon: TentTree, color: "border-amber-400/60 bg-amber-950/65 text-amber-200" },
          ].map((it, idx) => {
            const Icon = it.icon;
            return (
              <div
                key={it.label}
                style={{ animationDelay: `${idx * 120}ms` }}
                className={`hr-card-pop flex flex-col items-center gap-2 rounded-2xl border p-4 text-center backdrop-blur-md ${it.color}`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-xs font-extrabold text-white">{it.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (sceneId === 1) {
    return (
      <div className="hr-scene-fade flex w-full max-w-3xl flex-col items-center justify-center gap-4 sm:flex-row">
        <div className="hr-card-pop flex w-full flex-1 flex-col items-center gap-2 rounded-2xl border border-sky-400/60 bg-sky-950/75 p-5 text-center backdrop-blur-md">
          <MapPin className="h-8 w-8 text-sky-300" />
          <div className="text-sm font-black text-white">نماینده استان</div>
          <div className="text-[11px] text-sky-200">انتخاب از نقشه و تقسیمات ۱۴۰۴</div>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1 px-2">
          <span className="rounded-full bg-amber-400 px-3 py-0.5 text-[10px] font-black text-slate-950">معرفی رسمی</span>
          <ChevronLeft className="h-7 w-7 animate-pulse text-amber-300" />
        </div>
        <div className="hr-card-pop flex w-full flex-1 flex-col items-center gap-2 rounded-2xl border border-emerald-400/60 bg-emerald-950/75 p-5 text-center backdrop-blur-md" style={{ animationDelay: "180ms" }}>
          <Building2 className="h-8 w-8 text-emerald-300" />
          <div className="text-sm font-black text-white">مرکز هلدینگ</div>
          <div className="text-[11px] text-emerald-200">تشکیل پرونده اولیه روستاها</div>
        </div>
      </div>
    );
  }

  if (sceneId === 2) {
    return (
      <div className="hr-scene-fade flex w-full max-w-3xl flex-col items-center gap-4">
        <div className="grid w-full grid-cols-1 items-center gap-4 sm:grid-cols-3">
          <div className="hr-card-pop flex flex-col items-center gap-2 rounded-2xl border border-sky-400/60 bg-sky-950/75 p-4 text-center backdrop-blur-md">
            <ShieldCheck className="h-7 w-7 text-sky-300" />
            <div className="text-xs font-black text-white">انتساب با ABAC</div>
            <div className="text-[10px] text-sky-200">استان ← شهرستان ← چند روستا</div>
          </div>
          <div className="hr-card-pop flex flex-col items-center gap-2 rounded-2xl border-2 border-purple-400 bg-purple-950/85 p-5 text-center shadow-xl backdrop-blur-md" style={{ animationDelay: "150ms" }}>
            <UserCheck className="h-9 w-9 text-purple-200" />
            <div className="text-sm font-black text-white">راهبر (کمربسته)</div>
            <div className="text-[11px] text-purple-200">پنل اختصاصی منطقه تحت پوشش</div>
          </div>
          <div className="hr-card-pop flex flex-col items-center gap-2 rounded-2xl border border-emerald-400/60 bg-emerald-950/75 p-4 text-center backdrop-blur-md" style={{ animationDelay: "300ms" }}>
            <Compass className="h-7 w-7 text-emerald-300" />
            <div className="text-xs font-black text-white">زیرمجموعه منطقه</div>
            <div className="text-[10px] text-emerald-200">مشاهده نقشه، نمودار و روستاها</div>
          </div>
        </div>
      </div>
    );
  }

  if (sceneId === 3) {
    return (
      <div className="hr-scene-fade flex w-full max-w-3xl flex-col items-center gap-4">
        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { name: "شرکت کشاورزی", border: "border-emerald-400/70", text: "text-emerald-300" },
            { name: "شرکت دامپروری", border: "border-amber-400/70", text: "text-amber-300" },
            { name: "شرکت شیلات", border: "border-sky-400/70", text: "text-sky-300" },
            { name: "شرکت گردشگری", border: "border-purple-400/70", text: "text-purple-300" },
          ].map((c, idx) => (
            <div
              key={c.name}
              style={{ animationDelay: `${idx * 110}ms` }}
              className={`hr-card-pop rounded-2xl border bg-slate-950/80 p-3 text-center backdrop-blur-md ${c.border}`}
            >
              <div className="text-xs font-black text-white">{c.name}</div>
              <div className={`mt-1 text-[10px] font-bold ${c.text}`}>شاخص‌های ۱۰۰ امتیازی</div>
            </div>
          ))}
        </div>
        <div className="h-6 w-0.5 rounded-full bg-gradient-to-b from-amber-300 to-purple-400" />
        <div className="hr-card-pop inline-flex items-center gap-3 rounded-2xl border-2 border-purple-300 bg-purple-950/85 px-6 py-3 shadow-xl backdrop-blur-md" style={{ animationDelay: "380ms" }}>
          <UserCheck className="h-6 w-6 text-purple-200" />
          <div className="text-right">
            <div className="text-sm font-black text-white">دریافت توسط راهبر (کمربسته)</div>
            <div className="text-[11px] text-purple-200">آماده ارزیابی میدانی در روستاهای تحت پوشش</div>
          </div>
        </div>
      </div>
    );
  }

  if (sceneId === 4) {
    return (
      <div className="hr-scene-fade flex w-full max-w-2xl flex-col items-center gap-4">
        <div className="hr-card-pop w-full rounded-2xl border border-emerald-400/60 bg-slate-950/85 p-5 shadow-2xl backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-white">
              <FileCheck2 className="h-5 w-5 text-emerald-300" />
              شناسنامه عمومی روستا
            </div>
            <span className="rounded-full bg-emerald-500/20 px-3 py-0.5 text-[11px] font-bold text-emerald-200">
              تکمیل میدانی ✓
            </span>
          </div>
          <div className="space-y-2.5 text-[11px]">
            {[
              { label: "منابع آب و اقلیم", pct: 86, color: "bg-sky-400" },
              { label: "زیرساخت و راه دسترسی", pct: 74, color: "bg-emerald-400" },
              { label: "مشارکت اهالی و ظرفیت بومی", pct: 91, color: "bg-amber-400" },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between font-bold text-slate-200">
                  <span>{row.label}</span>
                  <span className="tabular-nums">{formatFaNumber(row.pct)}٪</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/15">
                  <div className={`hr-bar-anim h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (sceneId === 5) {
    return (
      <div className="hr-scene-fade grid w-full max-w-3xl gap-4 sm:grid-cols-2">
        <div className="hr-card-pop rounded-2xl border border-emerald-400/60 bg-emerald-950/80 p-5 text-center backdrop-blur-md">
          <Users className="mx-auto mb-2 h-8 w-8 text-emerald-300" />
          <div className="text-sm font-black text-white">شناسنامه خاص + دانای روستا</div>
          <div className="mt-1 text-[11px] text-emerald-200">ثبت تعداد دقیق اقامتگاه‌ها، گلخانه‌ها، مشاغل و زمین‌ها</div>
          <div className="mt-3 rounded-xl bg-white/10 py-2 text-lg font-black text-amber-300 tabular-nums">
            امتیاز انسانی: ۸۴ از ۱۰۰
          </div>
        </div>
        <div className="hr-card-pop rounded-2xl border border-indigo-400/60 bg-indigo-950/80 p-5 text-center backdrop-blur-md" style={{ animationDelay: "180ms" }}>
          <Bot className="mx-auto mb-2 h-8 w-8 text-indigo-300" />
          <div className="text-sm font-black text-white">مقایسه هوشمند AI</div>
          <div className="mt-1 text-[11px] text-indigo-200">تحلیل مستند بر پایه داده‌های واقعی و نقشه جغرافیایی</div>
          <div className="mt-3 rounded-xl bg-white/10 py-2 text-lg font-black text-emerald-300 tabular-nums">
            امتیاز هوشمند: ۸۲/۵ از ۱۰۰
          </div>
        </div>
      </div>
    );
  }

  if (sceneId === 6) {
    return (
      <div className="hr-scene-fade grid w-full max-w-3xl gap-4 sm:grid-cols-3">
        {[
          { title: "بررسی ظرفیت", desc: "تطبیق شناسنامه با بازار و زیرساخت", icon: Layers, color: "border-sky-400/60 bg-sky-950/75 text-sky-300" },
          { title: "فرصت سرمایه‌گذاری", desc: "انتشار شفاف در درگاه عمومی مردم", icon: Sparkles, color: "border-amber-400/60 bg-amber-950/75 text-amber-300" },
          { title: "تصویب و بودجه", desc: "تخصیص منابع و ابلاغ به شرکت مجری", icon: CheckCircle2, color: "border-emerald-400/60 bg-emerald-950/75 text-emerald-300" },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              style={{ animationDelay: `${idx * 150}ms` }}
              className={`hr-card-pop flex flex-col items-center gap-2 rounded-2xl border p-5 text-center backdrop-blur-md ${item.color}`}
            >
              <Icon className="h-8 w-8" />
              <div className="text-sm font-black text-white">{item.title}</div>
              <div className="text-[11px] text-slate-200">{item.desc}</div>
            </div>
          );
        })}
      </div>
    );
  }

  if (sceneId === 7) {
    return (
      <div className="hr-scene-fade grid w-full max-w-3xl gap-4 sm:grid-cols-2">
        <div className="hr-card-pop rounded-2xl border border-emerald-400/60 bg-slate-950/80 p-5 backdrop-blur-md">
          <div className="mb-2 text-xs font-black text-emerald-300">پیاده‌سازی طرح‌ها و معرفی عناصر</div>
          <ul className="space-y-2 text-xs text-slate-100">
            <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> معرفی بهره‌برداران برای تسهیلات</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> ثبت گزارش روزانه و عکس میدانی</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> کنترل پیشرفت فیزیکی و مالی</li>
          </ul>
        </div>
        <div className="hr-card-pop flex flex-col justify-center rounded-2xl border border-amber-400/60 bg-slate-950/80 p-5 text-center backdrop-blur-md" style={{ animationDelay: "180ms" }}>
          <div className="text-xs font-black text-amber-300">نمره‌دهی راهبر (کمربسته)</div>
          <div className="mt-2 text-3xl font-black text-white tabular-nums">۸۸ / ۱۰۰</div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/15">
            <div className="hr-bar-anim h-full rounded-full bg-gradient-to-l from-amber-300 via-emerald-400 to-teal-500" style={{ width: "88%" }} />
          </div>
          <div className="mt-2 text-[10px] text-emerald-200">عملکرد ممتاز منطقه ✓</div>
        </div>
      </div>
    );
  }

  return (
    <div className="hr-scene-fade flex w-full max-w-3xl flex-col items-center gap-4">
      <div className="hr-card-pop w-full rounded-3xl border-2 border-emerald-400/70 bg-emerald-950/85 p-6 text-center shadow-2xl backdrop-blur-md">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-lg">
          <Award className="h-6 w-6" />
        </div>
        <div className="text-lg font-black text-white">روستای خوداتکا، بهره‌ور و پایدار</div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[
            { label: "رشد درآمد پایدار", val: "↑ ۳۸٪", icon: TrendingUp, color: "text-emerald-300" },
            { label: "اشتغال‌زایی بومی", val: "پایدار", icon: Users, color: "text-amber-300" },
            { label: "رتبه در «برترین‌ها»", val: "شفاف", icon: Award, color: "text-sky-300" },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="rounded-2xl border border-white/15 bg-white/10 p-3">
                <Icon className={`mx-auto mb-1 h-5 w-5 ${k.color}`} />
                <div className={`text-sm font-black ${k.color}`}>{k.val}</div>
                <div className="mt-0.5 text-[10px] text-slate-200">{k.label}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SystemWorkflowSplash({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [elapsedInScene, setElapsedInScene] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  const triggerClose = useCallback(() => {
    setFadingOut(true);
    window.setTimeout(() => {
      setFadingOut(false);
      onClose();
    }, 550);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setSceneIdx(0);
    setElapsedInScene(0);
    setPlaying(true);
    setFadingOut(false);
  }, [open]);

  useEffect(() => {
    if (!open || !playing || fadingOut) return;
    const tickMs = 80;
    const id = window.setInterval(() => {
      setElapsedInScene((prev) => {
        const currentDur = SCENES[sceneIdx].durationMs;
        if (prev + tickMs >= currentDur) {
          if (sceneIdx < SCENES.length - 1) {
            setSceneIdx((s) => s + 1);
            return 0;
          }
          window.clearInterval(id);
          triggerClose();
          return currentDur;
        }
        return prev + tickMs;
      });
    }, tickMs);
    return () => window.clearInterval(id);
  }, [open, playing, sceneIdx, fadingOut, triggerClose]);

  if (!open) return null;

  const scene = SCENES[sceneIdx];
  const elapsedBefore = SCENES.slice(0, sceneIdx).reduce((s, sc) => s + sc.durationMs, 0);
  const totalElapsed = elapsedBefore + elapsedInScene;
  const totalPct = Math.min(100, (totalElapsed / TOTAL_MS) * 100);

  return (
    <div
      className={`fixed inset-0 z-[1500] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[3px] transition-opacity duration-500 ${
        fadingOut ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="معرفی موشن‌گرافیک چرخه کار سامانه هزار روستا"
    >
      <div
        className={`relative w-full max-w-4xl overflow-hidden rounded-3xl border border-emerald-400/35 bg-slate-950/95 shadow-2xl transition-transform duration-500 ${
          fadingOut ? "scale-95" : "scale-100"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-extrabold">معرفی تصویری چرخه کار سامانه طرح هزار روستا</div>
              <div className="text-[11px] text-emerald-200">{scene.badge} — {scene.title}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={triggerClose}
            className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-600/80"
          >
            <X className="h-3.5 w-3.5" />
            بستن و ورود به پنل
          </button>
        </div>

        {/* Motion Graphic Stage (HTML/Tailwind over static SVG backdrop => Zero jump!) */}
        <div className="relative flex min-h-[360px] flex-col items-center justify-between overflow-hidden px-5 pb-4 pt-7 sm:min-h-[390px] sm:px-8">
          <VillageBackdrop />

          <div key={scene.id} className="relative z-10 flex w-full flex-1 items-center justify-center py-2">
            <SceneStage sceneId={scene.id} />
          </div>

          {/* Cinema Subtitle */}
          <div className="relative z-10 mt-3 w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-950/80 px-5 py-2.5 text-center text-xs font-bold leading-6 text-white shadow-xl backdrop-blur-md sm:text-sm">
            {scene.subtitle}
          </div>
        </div>

        {/* Player Controls */}
        <div className="space-y-3 border-t border-white/10 bg-slate-950 px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-[10px] font-bold text-slate-300 tabular-nums">
              {formatClock(totalElapsed)}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-l from-amber-300 via-emerald-400 to-teal-500 transition-all duration-100"
                style={{ width: `${totalPct}%` }}
              />
            </div>
            <span className="w-12 shrink-0 text-left text-[10px] font-bold text-slate-400 tabular-nums">
              {formatClock(TOTAL_MS)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {SCENES.map((sc, i) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSceneIdx(i);
                    setElapsedInScene(0);
                  }}
                  title={sc.title}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                    i === sceneIdx
                      ? "bg-amber-400 text-slate-950"
                      : i < sceneIdx
                      ? "bg-emerald-700/75 text-emerald-100"
                      : "bg-white/10 text-slate-300 hover:bg-white/20"
                  }`}
                >
                  {formatFaNumber(i + 1)}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSceneIdx((s) => Math.max(0, s - 1));
                  setElapsedInScene(0);
                }}
                disabled={sceneIdx === 0}
                className="rounded-xl border border-white/15 bg-white/10 p-1.5 text-white transition hover:bg-white/20 disabled:opacity-40"
                title="پرده قبلی"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? "توقف" : "پخش"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSceneIdx((s) => Math.min(SCENES.length - 1, s + 1));
                  setElapsedInScene(0);
                }}
                disabled={sceneIdx === SCENES.length - 1}
                className="rounded-xl border border-white/15 bg-white/10 p-1.5 text-white transition hover:bg-white/20 disabled:opacity-40"
                title="پرده بعدی"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSceneIdx(0);
                  setElapsedInScene(0);
                  setPlaying(true);
                }}
                className="rounded-xl border border-white/15 bg-white/10 p-1.5 text-white transition hover:bg-white/20"
                title="پخش از ابتدا"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @keyframes hrSceneFade {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes hrCardPop {
          from { opacity: 0; transform: translateY(12px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hrBarAnim {
          from { transform: scaleX(0); transform-origin: right; }
          to { transform: scaleX(1); transform-origin: right; }
        }
        .hr-scene-fade {
          animation: hrSceneFade 0.5s ease-out both;
        }
        .hr-card-pop {
          animation: hrCardPop 0.55s ease-out both;
        }
        .hr-bar-anim {
          animation: hrBarAnim 1.2s ease-out both;
        }
      `}</style>
    </div>
  );
}
