"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  GraduationCap,
  Headphones,
  Layers,
  MapPin,
  MousePointer2,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Settings2,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { formatFaNumber } from "@/lib/persian";

type VisualType =
  | "sidebar_click"
  | "nominate_list"
  | "pipeline_bar"
  | "slider_ai"
  | "special_expert"
  | "elements_form"
  | "indicator_100"
  | "investment_publish"
  | "heatmap_toggle"
  | "support_ticket";

interface TrainingStep {
  title: string;
  subtitle: string;
  highlightMenu: string;
  pageTitle: string;
  ctaLabel: string;
  visual: VisualType;
  cursorPos: { top: string; right: string };
}

interface RoleTraining {
  id: string;
  roleTitle: string;
  steps: TrainingStep[];
}

const REAL_SIDEBAR = [
  { id: "dashboard", label: "داشبورد", icon: Layers },
  { id: "projects", label: "پرونده‌ها و پروژه‌ها", icon: Briefcase },
  { id: "investments", label: "فرصت‌های سرمایه‌گذاری", icon: Coins },
  { id: "villages", label: "شناسنامه و امتیازدهی روستاها", icon: MapPin },
  { id: "gis", label: "نقشه جامع GIS ایران", icon: MapPin },
  { id: "exec", label: "گزارش کلان", icon: Presentation },
  { id: "support", label: "پیام‌رسانی و تیکتینگ", icon: Headphones },
  { id: "integrations", label: "درگاه پیامک و هوش مصنوعی", icon: Settings2 },
];

const ROLE_TRAININGS: RoleTraining[] = [
  {
    id: "provincial_rep",
    roleTitle: "نماینده استانی",
    steps: [
      {
        title: "ورود به بخش شناسایی و امتیازدهی روستاها",
        subtitle: "از منوی سمت راست، گزینه «شناسنامه و امتیازدهی روستاها» را انتخاب کنید تا فهرست روستاهای استان نمایش داده شود.",
        highlightMenu: "villages",
        pageTitle: "شناسایی، امتیازدهی و انتخاب روستاها",
        ctaLabel: "ارسال روستا به مرکز",
        visual: "sidebar_click",
        cursorPos: { top: "48%", right: "18%" },
      },
      {
        title: "انتخاب گروهی روستاها و ارسال به مرکز",
        subtitle: "دکمه «ارسال روستا به مرکز (نماینده استانی)» را بزنید، روستاهای هدف و شرکت تخصصی را انتخاب و ارسال کنید.",
        highlightMenu: "villages",
        pageTitle: "پنجره ارسال گروهی روستا به مرکز",
        ctaLabel: "ثبت و ارسال به کمربسته",
        visual: "nominate_list",
        cursorPos: { top: "64%", right: "54%" },
      },
      {
        title: "پیگیری زنده روی نوار ۷ مرحله‌ای",
        subtitle: "با کلیک روی هر یک از ۷ کارت مرحله در بالای صفحه، وضعیت بررسی روستا در دست کمربسته، شرکت یا عملیات را ببینید.",
        highlightMenu: "villages",
        pageTitle: "چرخه‌کار ۷ مرحله‌ای پرونده روستا",
        ctaLabel: "فیلتر بر اساس مرحله",
        visual: "pipeline_bar",
        cursorPos: { top: "36%", right: "62%" },
      },
    ],
  },
  {
    id: "kamarbasteh",
    roleTitle: "کمربسته و راهبر روستا",
    steps: [
      {
        title: "تکمیل شناسنامه عمومی با غربیلک و AI",
        subtitle: "در جدول روستاها روی «پرونده و امتیازدهی» بزنید؛ برای هر شاخص، غربیلک (Slider) را بکشید و با «ارزیابی هوشمند AI» مقایسه کنید.",
        highlightMenu: "villages",
        pageTitle: "تب ۲: شناسنامه عمومی (غربیلک + AI)",
        ctaLabel: "ارزیابی هوشمند AI",
        visual: "slider_ai",
        cursorPos: { top: "55%", right: "58%" },
      },
      {
        title: "تکمیل شناسنامه خاص با دانای محلی روستا",
        subtitle: "پس از تأیید حداقلیات شرکت، نام متخصص و دانای روستا و جزئیات دقیق (تعداد بوم‌گردی، گلخانه و اشتغال) را ثبت کنید.",
        highlightMenu: "villages",
        pageTitle: "تب ۳: شناسنامه خاص روستا",
        ctaLabel: "ارسال به نقش‌های بالاسری",
        visual: "special_expert",
        cursorPos: { top: "68%", right: "50%" },
      },
      {
        title: "معرفی عناصر و افراد برای دریافت تسهیلات",
        subtitle: "پس از تأیید نهایی، در تب «عملیات و معرفی عناصر»، افراد و مشاغل روستا را برای تسهیلات یا خدمات معرفی کنید.",
        highlightMenu: "villages",
        pageTitle: "تب ۴: معرفی عناصر و بهره‌برداران",
        ctaLabel: "معرفی برای تسهیلات",
        visual: "elements_form",
        cursorPos: { top: "70%", right: "45%" },
      },
    ],
  },
  {
    id: "company",
    roleTitle: "شرکت‌های تخصصی",
    steps: [
      {
        title: "تعریف شاخص‌های اختصاصی ۱۰۰ امتیازی",
        subtitle: "از صفحه روستاها دکمه «شاخص‌های ۱۰۰ امتیازی شرکت‌ها» را باز کنید و معیارهای حوزه خود را طوری تنظیم کنید که جمع آن‌ها ۱۰۰ شود.",
        highlightMenu: "villages",
        pageTitle: "مدیریت شاخص‌های ۱۰۰ امتیازی شرکت",
        ctaLabel: "افزودن شاخص جدید",
        visual: "indicator_100",
        cursorPos: { top: "48%", right: "55%" },
      },
      {
        title: "بررسی و انتشار فرصت‌های سرمایه‌گذاری",
        subtitle: "از منوی «فرصت‌های سرمایه‌گذاری»، پیش‌نویس‌های پیشنهادی هوش مصنوعی را بررسی و پس از تأیید روی سایت عمومی منتشر کنید.",
        highlightMenu: "investments",
        pageTitle: "مدیریت فرصت‌های سرمایه‌گذاری",
        ctaLabel: "تأیید و انتشار در سایت",
        visual: "investment_publish",
        cursorPos: { top: "36%", right: "18%" },
      },
    ],
  },
  {
    id: "holding",
    roleTitle: "مدیران و هلدینگ",
    steps: [
      {
        title: "مشاهده گزارش کلان و لایه حرارتی نقشه",
        subtitle: "از منوی سمت راست وارد «گزارش کلان» شوید؛ روی هر بخش ساختار سازمانی هاور کنید و لایه حرارتی طرح‌ها و تیکت‌ها را بررسی نمایید.",
        highlightMenu: "exec",
        pageTitle: "گزارش کلان و پایش حرارتی ایران",
        ctaLabel: "حرارتی طرح‌ها / تیکت‌ها",
        visual: "heatmap_toggle",
        cursorPos: { top: "64%", right: "18%" },
      },
      {
        title: "اتصال کلیدهای واقعی OpenAI و پیامک",
        subtitle: "در منوی «درگاه پیامک و هوش مصنوعی»، کلید واقعی API را ثبت کنید تا تحلیل‌ها و پیامک‌های OTP به‌صورت زنده فعال شوند.",
        highlightMenu: "integrations",
        pageTitle: "تنظیمات و یکپارچه‌سازی API",
        ctaLabel: "تست اتصال زنده",
        visual: "sidebar_click",
        cursorPos: { top: "82%", right: "18%" },
      },
    ],
  },
  {
    id: "support",
    roleTitle: "کارشناس پشتیبانی",
    steps: [
      {
        title: "رسیدگی به تیکت‌ها و گزارش‌های مردمی",
        subtitle: "از منوی «پیام‌رسانی و تیکتینگ»، تیکت‌های جدید را باز کرده، پاسخ را ثبت کنید تا کد رهگیری و وضعیت برای کاربر به‌روز شود.",
        highlightMenu: "support",
        pageTitle: "مرکز تیکتینگ و پاسخ‌گویی",
        ctaLabel: "ارسال پاسخ و بستن تیکت",
        visual: "support_ticket",
        cursorPos: { top: "73%", right: "18%" },
      },
    ],
  },
];

function TrainingMiniScreen({ step }: { step: TrainingStep }) {
  return (
    <div className="relative flex h-full w-full overflow-hidden rounded-2xl border border-white/15 bg-[#f4f7f9] text-slate-900 shadow-2xl">
      <style>{`
        @keyframes mockSliderMove {
          0%, 100% { width: 58%; }
          50% { width: 84%; }
        }
        @keyframes mockBarPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.04); }
        }
        @keyframes mockCursorFloat {
          0%, 100% { transform: translate(0, 0); }
          50% { transform: translate(-8px, -6px); }
        }
      `}</style>

      {/* Real-Style Right RTL Sidebar Replica */}
      <aside className="hidden w-52 shrink-0 flex-col border-l border-slate-200 bg-white p-3 sm:flex">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-[10px] font-black text-white">
            هـر
          </div>
          <div className="text-[11px] font-black text-slate-800">طرح هزار روستا</div>
        </div>
        <div className="space-y-1">
          {REAL_SIDEBAR.map((item) => {
            const Icon = item.icon;
            const active = step.highlightMenu === item.id;
            return (
              <div
                key={item.id}
                className={`relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition-all ${
                  active
                    ? "bg-emerald-600 text-white shadow-md ring-2 ring-amber-400"
                    : "text-slate-600"
                }`}
              >
                {active && (
                  <span className="absolute -left-1 h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />
                )}
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Mock Content Area */}
      <div className="flex flex-1 flex-col p-4">
        {/* Top Mock Header */}
        <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-slate-900">{step.pageTitle}</span>
          </div>
          <span
            style={{ animation: "mockBarPulse 2s ease-in-out infinite" }}
            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm ring-2 ring-amber-300/80"
          >
            {step.ctaLabel}
          </span>
        </div>

        {/* Step-Specific Animated UI Graphic */}
        <div className="flex-1 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          {step.visual === "slider_ai" && (
            <div className="space-y-3 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-extrabold">تأمین آب پایدار (سقف ۲۵)</span>
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">AI: ۲۱</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                <div
                  style={{ animation: "mockSliderMove 3.2s ease-in-out infinite" }}
                  className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-extrabold">زیرساخت و راه دسترسی (سقف ۲۰)</span>
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">AI: ۱۷</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full w-3/4 rounded-full bg-gradient-to-l from-emerald-500 to-teal-600" />
              </div>
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-[10px] text-indigo-900">
                <Sparkles className="ml-1 inline h-3 w-3 text-indigo-600" />
                تحلیل زنده هوش مصنوعی: امتیاز انسانی و هوش مصنوعی هم‌راستا هستند.
              </div>
            </div>
          )}

          {step.visual === "nominate_list" && (
            <div className="space-y-2 text-[11px]">
              {["روستای قلات (فارس)", "روستای ماسوله (گیلان)", "روستای خرو علیا (خراسان رضوی)"].map((v, i) => (
                <div
                  key={v}
                  className={`flex items-center justify-between rounded-lg border p-2 ${
                    i < 2 ? "border-emerald-400 bg-emerald-50" : "border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className={`h-4 w-4 ${i < 2 ? "text-emerald-600" : "text-slate-300"}`} />
                    {v}
                  </div>
                  <span className="rounded bg-sky-100 px-2 py-0.5 text-[9px] font-bold text-sky-800">آماده ارسال</span>
                </div>
              ))}
            </div>
          )}

          {step.visual === "pipeline_bar" && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 text-[10px]">
                {["ارسال به مرکز", "ارجاع کمربسته", "شناسنامه عمومی", "تأیید شرکت"].map((st, idx) => (
                  <div
                    key={st}
                    className={`rounded-lg border p-2 text-center font-bold ${
                      idx === 2 ? "border-amber-400 bg-amber-50 text-amber-900 ring-2 ring-amber-300" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="text-sm font-black">{formatFaNumber(idx + 1)}</div>
                    {st}
                  </div>
                ))}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full w-3/5 rounded-full bg-emerald-600 animate-pulse" />
              </div>
            </div>
          )}

          {step.visual === "special_expert" && (
            <div className="space-y-2.5 text-[11px]">
              <div className="rounded-lg border border-purple-200 bg-purple-50 p-2 font-bold text-purple-900">
                نام متخصص و دانای محلی: استاد حسین رضایی (معتمد روستا)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 p-2">تعداد اقامتگاه بوم‌گردی: <strong>۳ واحد</strong></div>
                <div className="rounded-lg border border-slate-200 p-2">تعداد گلخانه‌ها: <strong>۴ واحد</strong></div>
              </div>
            </div>
          )}

          {step.visual === "elements_form" && (
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                <span className="font-bold">گلخانه هیدروپونیک ۵۰۰ متری</span>
                <span className="rounded bg-emerald-600 px-2 py-0.5 text-[9px] font-bold text-white">معرفی برای تسهیلات</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-2">
                <span className="font-bold">اقامتگاه بوم‌گردی سنتی</span>
                <span className="rounded bg-sky-600 px-2 py-0.5 text-[9px] font-bold text-white">خدمات تخصصی</span>
              </div>
            </div>
          )}

          {step.visual === "indicator_100" && (
            <div className="space-y-2.5 text-[11px]">
              <div className="flex justify-between font-bold">
                <span>مجموع سقف امتیاز شاخص‌های شرکت:</span>
                <span className="text-emerald-700">۱۰۰ از ۱۰۰ امتیاز</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full w-full rounded-full bg-emerald-600" />
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="rounded border p-1.5">منابع آب: <strong>۲۵</strong></div>
                <div className="rounded border p-1.5">زیرساخت: <strong>۲۰</strong></div>
                <div className="rounded border p-1.5">نیروی کار: <strong>۲۰</strong></div>
                <div className="rounded border p-1.5">ظرفیت تخصصی: <strong>۳۵</strong></div>
              </div>
            </div>
          )}

          {step.visual === "investment_publish" && (
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 p-2.5">
                <div>
                  <div className="font-black">گلخانه هیدروپونیک گیاهان دارویی</div>
                  <div className="text-[10px] text-slate-600">سرمایه: ۴٬۵۰۰ میلیون تومان • AI ۸۹٪</div>
                </div>
                <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white">منتشرشده</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 p-2.5">
                <div>
                  <div className="font-black">واحد سورتینگ و بسته‌بندی باغی</div>
                  <div className="text-[10px] text-slate-600">پیش‌نویس هوشمند • منتظر تأیید</div>
                </div>
                <span className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-white">تأیید و انتشار</span>
              </div>
            </div>
          )}

          {step.visual === "heatmap_toggle" && (
            <div className="relative flex h-32 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-50 to-sky-100">
              <div className="absolute h-24 w-24 animate-ping rounded-full bg-red-500/35" />
              <div className="h-16 w-16 rounded-full bg-orange-500/50 blur-[2px]" />
              <div className="absolute right-8 bottom-4 h-12 w-12 rounded-full bg-blue-600/45" />
              <span className="relative z-10 rounded-full bg-white/90 px-3 py-1 text-[10px] font-black text-slate-800 shadow">
                لایه حرارتی قرمز (بیشترین) تا آبی (کمترین)
              </span>
            </div>
          )}

          {step.visual === "support_ticket" && (
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between rounded-lg border border-sky-200 bg-sky-50 p-2">
                <span className="font-bold">تیکت #TKT-1024 • پیگیری تسهیلات روستا</span>
                <span className="rounded bg-rose-500 px-2 py-0.5 text-[9px] font-bold text-white">جدید</span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-[10px] text-slate-600">
                پاسخ کارشناس ثبت شد و کد رهگیری برای کاربر ارسال گردید.
              </div>
            </div>
          )}

          {step.visual === "sidebar_click" && (
            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-center font-bold">
                <Building2 className="mx-auto mb-1 h-4 w-4 text-emerald-700" />
                شرکت‌ها
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-center font-bold">
                <Users className="mx-auto mb-1 h-4 w-4 text-sky-700" />
                کمربسته‌ها
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-center font-bold">
                <FileSpreadsheet className="mx-auto mb-1 h-4 w-4 text-amber-700" />
                گزارش‌ها
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Animated Guiding Cursor */}
      <div
        style={{
          top: step.cursorPos.top,
          right: step.cursorPos.right,
          animation: "mockCursorFloat 2.2s ease-in-out infinite",
        }}
        className="pointer-events-none absolute z-30 flex items-center gap-1 rounded-full bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950 shadow-xl ring-2 ring-white transition-all duration-700"
      >
        <MousePointer2 className="h-3.5 w-3.5" />
        کلیک کنید
      </div>
    </div>
  );
}

export default function TrainingCenterPage() {
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  const role = ROLE_TRAININGS[selectedRoleIdx];
  const step = role.steps[stepIdx] || role.steps[0];

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % role.steps.length);
    }, 5200);
    return () => window.clearInterval(t);
  }, [playing, role.steps.length]);

  const progressPct = ((stepIdx + 1) / role.steps.length) * 100;

  return (
    <AppShell
      title="مرکز آموزش نقش‌ها (موشن‌گرافیک رابط واقعی سامانه)"
      subtitle="نمایش ویدئویی و تعاملی منوهای واقعی سامانه به همراه نشانگر راهنما و زیرنویس فارسی"
    >
      <div className="space-y-4">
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

        <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 text-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 bg-slate-900 px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
              <span className="font-extrabold">آموزش تعاملی: {role.roleTitle}</span>
              <span className="hidden text-slate-400 sm:inline">• {step.title}</span>
            </div>
            <span className="text-[11px] text-slate-400">
              پرده {formatFaNumber(stepIdx + 1)} از {formatFaNumber(role.steps.length)}
            </span>
          </div>

          <div className="relative flex flex-col gap-3 p-4 sm:p-5">
            <div className="h-[310px] w-full sm:h-[360px]">
              <TrainingMiniScreen step={step} />
            </div>

            {/* Persian Subtitle Bar */}
            <div className="rounded-2xl border border-amber-400/30 bg-black/80 px-5 py-2.5 text-center backdrop-blur-md">
              <p className="text-xs font-medium leading-7 text-amber-100 sm:text-sm">
                {step.subtitle}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-white/10 bg-slate-900 px-5 py-3">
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
