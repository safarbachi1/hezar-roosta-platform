"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  GraduationCap,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  Headphones,
  Building2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { formatFaNumber } from "@/lib/persian";

interface TrainingStep {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

interface RoleTraining {
  id: string;
  roleTitle: string;
  description: string;
  steps: TrainingStep[];
}

const ROLE_TRAININGS: RoleTraining[] = [
  {
    id: "provincial_rep",
    roleTitle: "نماینده استانی",
    description: "شناسایی، انتخاب و ارسال روستاهای هدف استان به مرکز و پیگیری وضعیت بررسی آن‌ها",
    steps: [
      {
        title: "ورود به بخش شناسایی روستاها",
        subtitle: "از منوی «روستاها و نقشه GIS» وارد صفحه «شناسنامه و امتیازدهی روستاها» شوید و روستاهای استان خود را مشاهده کنید.",
        icon: MapPin,
        accent: "from-sky-500 to-blue-600",
      },
      {
        title: "انتخاب و ارسال گروهی روستا به مرکز",
        subtitle: "روی دکمه «ارسال روستا به مرکز (نماینده استانی)» کلیک کنید، روستاهای واجد شرایط و شرکت تخصصی را انتخاب و ارسال نمایید.",
        icon: CheckCircle2,
        accent: "from-emerald-500 to-teal-600",
      },
      {
        title: "رصد مرحله پیشرفت روی نوار ۷ مرحله‌ای",
        subtitle: "با کلیک روی هر یک از ۷ کارت مرحله در بالای صفحه، می‌توانید ببینید کدام روستا در دست کمربسته، شرکت یا عملیات است.",
        icon: Sparkles,
        accent: "from-amber-500 to-orange-600",
      },
    ],
  },
  {
    id: "kamarbasteh",
    roleTitle: "کمربسته و راهبر روستا",
    description: "تکمیل شناسنامه عمومی، امتیازدهی با غربیلک و AI، تکمیل شناسنامه خاص با دانای روستا و معرفی عناصر",
    steps: [
      {
        title: "باز کردن پرونده ارجاع‌شده",
        subtitle: "در جدول روستاها، روی دکمه «پرونده و امتیازدهی» کنار روستای ارجاع‌شده به شما کلیک کنید.",
        icon: Users,
        accent: "from-indigo-500 to-violet-600",
      },
      {
        title: "تکمیل شناسنامه عمومی با غربیلک و AI",
        subtitle: "برای هر شاخص ۱۰۰ امتیازی شرکت، غربیلک را بکشید یا عدد را دستی وارد کنید و با «ارزیابی هوشمند AI» نمره خود را با تحلیل سامانه مقایسه نمایید.",
        icon: Sliders,
        accent: "from-emerald-500 to-teal-600",
      },
      {
        title: "تکمیل شناسنامه خاص با متخصص و دانای روستا",
        subtitle: "پس از تأیید حداقلیات توسط شرکت، نام متخصص و دانای محلی روستا را ثبت کنید و جزئیات دقیق (مثل تعداد بوم‌گردی و گلخانه) را تکمیل نمایید.",
        icon: Sparkles,
        accent: "from-purple-500 to-fuchsia-600",
      },
      {
        title: "معرفی عناصر و افراد برای تسهیلات",
        subtitle: "پس از تأیید نهایی، در تب «عملیات و معرفی عناصر»، افراد و مشاغل روستا را برای دریافت خدمت یا تسهیلات معرفی کنید.",
        icon: CheckCircle2,
        accent: "from-amber-500 to-orange-600",
      },
    ],
  },
  {
    id: "company",
    roleTitle: "شرکت‌های تخصصی",
    description: "تعریف شاخص‌های ۱۰۰ امتیازی، تأیید حداقلیات شناسنامه عمومی، مدیریت پروژه‌ها و فرصت‌های سرمایه‌گذاری",
    steps: [
      {
        title: "تعریف شاخص‌های اختصاصی ۱۰۰ امتیازی",
        subtitle: "در صفحه روستاها وارد «شاخص‌های ۱۰۰ امتیازی شرکت‌ها» شوید و معیارهای حوزه کشاورزی، دامداری، شیلات یا گردشگری را طوری تعریف کنید که جمع آن‌ها ۱۰۰ شود.",
        icon: Sliders,
        accent: "from-emerald-500 to-teal-600",
      },
      {
        title: "بررسی و تأیید حداقلیات شناسنامه عمومی",
        subtitle: "پرونده‌های ارسال‌شده از کمربسته را بازبینی کرده و با زدن «تأیید حداقلیات شرکت»، مرحله شناسنامه خاص را فعال نمایید.",
        icon: Building2,
        accent: "from-sky-500 to-blue-600",
      },
      {
        title: "مدیریت فرصت‌های سرمایه‌گذاری و عملیات",
        subtitle: "در منوی «فرصت‌های سرمایه‌گذاری» پیش‌نویس‌های هوش مصنوعی را بررسی و پس از تأیید در صفحه عمومی منتشر کنید.",
        icon: Sparkles,
        accent: "from-amber-500 to-orange-600",
      },
    ],
  },
  {
    id: "holding",
    roleTitle: "مدیران و هلدینگ",
    description: "پایش کلان، لایه حرارتی نقشه GIS، گزارش ویژه بالاسری‌ها، تأیید نهایی و کنترل امنیت سامانه",
    steps: [
      {
        title: "مشاهده گزارش موشن‌گرافیک بالاسری‌ها",
        subtitle: "از منوی «گزارش‌ها و پشتیبانی» وارد «گزارش ویژه بالاسری‌ها» شوید تا سلسله‌مراتب، طرح‌های پیشرو و نقشه حرارتی را یکجا مشاهده کنید.",
        icon: ShieldCheck,
        accent: "from-amber-500 to-orange-600",
      },
      {
        title: "تحلیل نقشه با لایه حرارتی طرح‌ها و تیکت‌ها",
        subtitle: "در نقشه داشبورد یا GIS، حالت «حرارتی طرح‌ها» یا «حرارتی تیکت‌ها» را بزنید تا استان‌های پرتراکم با طیف قرمز تا آبی مشخص شوند.",
        icon: MapPin,
        accent: "from-rose-500 to-red-600",
      },
      {
        title: "بررسی امنیت، API و لاگ ممیزی",
        subtitle: "در بخش امنیت و یکپارچه‌سازی، کلیدهای واقعی OpenAI و پیامک (کاوه‌نگار/ملی‌پیامک) را ثبت و گزارش ممیزی زنجیره‌ای را پایش کنید.",
        icon: CheckCircle2,
        accent: "from-emerald-500 to-teal-600",
      },
    ],
  },
  {
    id: "support",
    roleTitle: "کارشناس پشتیبانی",
    description: "رسیدگی به تیکت‌ها و گزارش‌های مردمی، پیگیری کد رهگیری و پاسخ‌گویی به متقاضیان سرمایه‌گذاری",
    steps: [
      {
        title: "مشاهده تیکت‌های جدید و بازخورد مردم",
        subtitle: "از منوی «پیام‌رسانی و تیکتینگ» درخواست‌های ثبت‌شده از درگاه عمومی و پنل را بررسی و اولویت‌بندی کنید.",
        icon: Headphones,
        accent: "from-sky-500 to-indigo-600",
      },
      {
        title: "پاسخ‌گویی به متقاضیان سرمایه‌گذاری",
        subtitle: "در تب «ثبت‌نام‌کننده‌ها و سوالات» صفحه فرصت‌های سرمایه‌گذاری، پاسخ سوالات را ثبت و وضعیت پیگیری را به‌روزرسانی کنید.",
        icon: CheckCircle2,
        accent: "from-emerald-500 to-teal-600",
      },
    ],
  },
];

export default function TrainingCenterPage() {
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  const role = ROLE_TRAININGS[selectedRoleIdx];
  const step = role.steps[stepIdx] || role.steps[0];
  const StepIcon = step.icon;

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % role.steps.length);
    }, 4500);
    return () => window.clearInterval(t);
  }, [playing, role.steps.length]);

  const progressPct = ((stepIdx + 1) / role.steps.length) * 100;

  return (
    <AppShell
      title="مرکز آموزش نقش‌ها (موشن‌گرافیک دوبعدی)"
      subtitle="آموزش تعاملی و ویدئویی کارکرد واقعی سامانه به تفکیک هر نقش سازمانی به همراه زیرنویس فارسی"
    >
      <div className="space-y-5">
        {/* Role Picker Pills */}
        <div className="flex flex-wrap gap-2">
          {ROLE_TRAININGS.map((r, idx) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setSelectedRoleIdx(idx);
                setStepIdx(0);
                setPlaying(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                selectedRoleIdx === idx
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              {r.roleTitle}
            </button>
          ))}
        </div>

        {/* 16:9 Cinema Motion-Graphic Video Frame with Persian Subtitles */}
        <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 text-white shadow-2xl">
          {/* Top Bar */}
          <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/90 px-5 py-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
              <span className="font-extrabold">آموزش تعاملی: {role.roleTitle}</span>
            </div>
            <span className="text-[11px] text-slate-400">
              پرده {formatFaNumber(stepIdx + 1)} از {formatFaNumber(role.steps.length)}
            </span>
          </div>

          {/* 2D Animated Visual Stage */}
          <div className="relative flex aspect-[16/8.2] flex-col items-center justify-center overflow-hidden p-8">
            <div className={`pointer-events-none absolute h-80 w-80 rounded-full bg-gradient-to-br ${step.accent} opacity-25 blur-3xl animate-pulse`} />

            <div key={`${role.id}-${stepIdx}`} className="relative z-10 flex flex-col items-center text-center animate-fade-up">
              <div className={`mb-5 flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br ${step.accent} shadow-2xl ring-4 ring-white/15`}>
                <StepIcon className="h-12 w-12 text-white" />
              </div>

              <div className="inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-amber-300">
                گام {formatFaNumber(stepIdx + 1)}
              </div>
              <h2 className="mt-3 text-xl font-black sm:text-3xl">{step.title}</h2>
            </div>

            {/* Persian Subtitle Box at Bottom of Video Frame */}
            <div className="absolute inset-x-4 bottom-4 z-20 mx-auto max-w-3xl rounded-2xl border border-white/15 bg-black/75 px-5 py-3 text-center backdrop-blur-md">
              <p className="text-xs font-medium leading-7 text-amber-100 sm:text-sm">
                {step.subtitle}
              </p>
            </div>
          </div>

          {/* Video Timeline & Playback Controls */}
          <div className="space-y-3 border-t border-white/10 bg-slate-900 px-5 py-3.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? "توقف" : "پخش"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStepIdx(0);
                    setPlaying(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  از ابتدا
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {role.steps.map((st, idx) => (
                  <button
                    key={st.title}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      idx === stepIdx ? "bg-amber-400 text-slate-950" : "bg-white/10 text-slate-300 hover:bg-white/20"
                    }`}
                  >
                    گام {formatFaNumber(idx + 1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
