"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { formatFaNumber } from "@/lib/persian";

interface SplashScene {
  id: number;
  title: string;
  badge: string;
  subtitle: string;
  durationMs: number;
}

const SCENES: SplashScene[] = [
  {
    id: 0,
    badge: "گام ۱ از ۷",
    title: "روستا و اهالی (عناصر پایه)",
    subtitle: "همه چیز از روستا، ظرفیت‌های بومی، مشاغل خرد و اهالی پرانرژی آن آغاز می‌شود.",
    durationMs: 4200,
  },
  {
    id: 1,
    badge: "گام ۲ از ۷",
    title: "معرفی راهبر (کمربسته) توسط نماینده استان",
    subtitle: "نماینده استان، روستاهای هدف را انتخاب و راهبر (کمربسته) بومی را برای هر منطقه معرفی می‌کند.",
    durationMs: 4400,
  },
  {
    id: 2,
    badge: "گام ۳ از ۷",
    title: "ارسال شاخص‌های شرکت‌های تخصصی به کمربسته",
    subtitle: "شرکت‌های کشاورزی، دامپروری، شیلات و گردشگری شاخص‌های استاندارد خود را به راهبر (کمربسته) ارسال می‌کنند.",
    durationMs: 4500,
  },
  {
    id: 3,
    badge: "گام ۴ از ۷",
    title: "حضور در روستا و تشکیل شناسنامه جامع",
    subtitle: "راهبر (کمربسته) در روستا حاضر شده، عناصر محلی را بررسی و شناسنامه عمومی و خاص روستا را تشکیل می‌دهد.",
    durationMs: 4600,
  },
  {
    id: 4,
    badge: "گام ۵ از ۷",
    title: "ارزیابی ظرفیت و فرصت‌ها توسط شرکت‌ها و AI",
    subtitle: "شناسنامه به شرکت‌ها ارسال می‌شود تا فرصت‌های سرمایه‌گذاری و تناسب طرح با ظرفیت روستا را هوشمندانه بررسی کنند.",
    durationMs: 4500,
  },
  {
    id: 5,
    badge: "گام ۶ از ۷",
    title: "اجرای طرح‌ها، راهبری و نمره‌دهی",
    subtitle: "طرح‌ها در روستا اجرا می‌شوند و راهبر (کمربسته) پیشرفت عملیات را هدایت، پایش و با شاخص‌های دقیق نمره‌دهی می‌کند.",
    durationMs: 4600,
  },
  {
    id: 6,
    badge: "گام ۷ از ۷",
    title: "پایش مستمر و خوداتکایی پایدار",
    subtitle: "پس از اجرا، اثربخشی اقتصادی و اشتغال پایش می‌شود تا روستا به درآمد پایدار و خوداتکایی کامل برسد.",
    durationMs: 4600,
  },
];

const TOTAL_MS = SCENES.reduce((s, sc) => s + sc.durationMs, 0);

function SceneGraphic({ sceneId }: { sceneId: number }) {
  return (
    <svg
      viewBox="0 0 800 320"
      className="h-full w-full select-none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="55%" stopColor="#0c4a6e" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>
        <linearGradient id="sunGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id="hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#047857" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
        <linearGradient id="hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="emeraldGlow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.1" />
          <stop offset="50%" stopColor="#34d399" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {/* Background Sky */}
      <rect width="800" height="320" fill="url(#skyGrad)" />

      {/* Subtle twinkling stars */}
      <circle cx="110" cy="45" r="2" fill="#e2e8f0" opacity="0.65" className="animate-pulse" />
      <circle cx="240" cy="70" r="1.5" fill="#fde68a" opacity="0.7" className="animate-pulse" />
      <circle cx="570" cy="52" r="2" fill="#e2e8f0" opacity="0.55" className="animate-pulse" />
      <circle cx="690" cy="84" r="1.8" fill="#a7f3d0" opacity="0.65" className="animate-pulse" />

      {/* Glowing Sun */}
      <g className={sceneId === 6 ? "animate-pulse" : ""}>
        <circle cx={sceneId === 6 ? 400 : 660} cy={sceneId === 6 ? 88 : 74} r="54" fill="#fbbf24" opacity="0.14" />
        <circle cx={sceneId === 6 ? 400 : 660} cy={sceneId === 6 ? 88 : 74} r="32" fill="url(#sunGrad)" />
      </g>

      {/* Rolling Mountains & Hills */}
      <path d="M0 240 Q150 150 320 215 T640 195 T800 225 L800 320 L0 320 Z" fill="url(#hill1)" opacity="0.85" />
      <path d="M0 258 Q220 205 420 245 T800 232 L800 320 L0 320 Z" fill="url(#hill2)" />

      {/* Ground Village Base (always visible softly for continuity) */}
      <g transform="translate(310, 198)" opacity={sceneId === 2 ? 0.45 : 1}>
        {/* House 1 */}
        <rect x="0" y="34" width="46" height="36" rx="4" fill="#f8fafc" />
        <polygon points="-6,36 23,12 52,36" fill="#d97706" />
        <rect x="17" y="48" width="12" height="22" rx="2" fill="#78350f" />
        <rect x="6" y="44" width="8" height="8" rx="1" fill="#fde68a" />
        {/* House 2 */}
        <rect x="62" y="24" width="56" height="46" rx="4" fill="#f1f5f9" />
        <polygon points="55,26 90,0 125,26" fill="#0f766e" />
        <rect x="82" y="44" width="16" height="26" rx="2" fill="#134e4a" />
        <rect x="68" y="34" width="10" height="10" rx="1" fill="#fef08a" />
        <rect x="102" y="34" width="10" height="10" rx="1" fill="#fef08a" />
        {/* House 3 */}
        <rect x="132" y="38" width="44" height="32" rx="4" fill="#f8fafc" />
        <polygon points="126,40 154,18 182,40" fill="#b45309" />
        <rect x="148" y="50" width="12" height="20" rx="2" fill="#451a03" />
        {/* Trees */}
        <rect x="-24" y="50" width="6" height="20" fill="#713f12" />
        <circle cx="-21" cy="40" r="16" fill="#15803d" />
        <rect x="194" y="48" width="6" height="22" fill="#713f12" />
        <circle cx="197" cy="36" r="18" fill="#166534" />
      </g>

      {/* SCENE 0: Village & Villagers / Elements */}
      {sceneId === 0 && (
        <g className="hr-scene-enter">
          {/* Glowing Community Ring */}
          <ellipse cx="400" cy="268" rx="170" ry="20" fill="#34d399" opacity="0.22" className="animate-pulse" />
          {/* Villager figures */}
          {[225, 265, 535, 575].map((vx, i) => (
            <g key={vx} transform={`translate(${vx}, 220)`} className="hr-float" style={{ animationDelay: `${i * 0.25}s` }}>
              <circle cx="0" cy="10" r="9" fill="#fde68a" />
              <rect x="-9" y="21" width="18" height="24" rx="7" fill={i % 2 === 0 ? "#10b981" : "#38bdf8"} />
              <line x1="-10" y1="26" x2="-16" y2="16" stroke={i % 2 === 0 ? "#10b981" : "#38bdf8"} strokeWidth="4" strokeLinecap="round" />
              <line x1="10" y1="26" x2="16" y2="18" stroke={i % 2 === 0 ? "#10b981" : "#38bdf8"} strokeWidth="4" strokeLinecap="round" />
            </g>
          ))}
          {/* Label badges */}
          <g transform="translate(300, 108)">
            <rect width="200" height="36" rx="18" fill="#064e3b" stroke="#34d399" strokeWidth="2" />
            <text x="100" y="23" textAnchor="middle" fill="#ecfdf5" fontSize="14" fontWeight="800">
              روستا و اهالی (عناصر پایه)
            </text>
          </g>
        </g>
      )}

      {/* SCENE 1: Provincial Rep introduces Kamarbasteh */}
      {sceneId === 1 && (
        <g className="hr-scene-enter">
          {/* Province Rep Card (Left) */}
          <g transform="translate(88, 96)">
            <rect width="175" height="92" rx="18" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="2.5" />
            <circle cx="88" cy="30" r="14" fill="#38bdf8" opacity="0.25" />
            <circle cx="88" cy="30" r="8" fill="#bae6fd" />
            <text x="88" y="60" textAnchor="middle" fill="#f0f9ff" fontSize="14" fontWeight="800">
              نماینده استان
            </text>
            <text x="88" y="79" textAnchor="middle" fill="#7dd3fc" fontSize="11">
              انتخاب روستا و معرفی
            </text>
          </g>

          {/* Animated Connection Arc */}
          <path
            d="M 264 142 Q 395 66 520 142"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="3.5"
            strokeDasharray="10 8"
            className="hr-dash-flow"
          />
          <g transform="translate(358, 86)">
            <rect width="84" height="24" rx="12" fill="#f59e0b" />
            <text x="42" y="16" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900">
              انتساب رسمی
            </text>
          </g>

          {/* Kamarbasteh Card (Right) */}
          <g transform="translate(525, 96)" className="hr-float">
            <rect width="185" height="92" rx="18" fill="#3b0764" stroke="#c084fc" strokeWidth="2.5" />
            <circle cx="92" cy="30" r="14" fill="#a855f7" opacity="0.3" />
            <circle cx="92" cy="30" r="8" fill="#f3e8ff" />
            <text x="92" y="60" textAnchor="middle" fill="#faf5ff" fontSize="14" fontWeight="800">
              راهبر (کمربسته)
            </text>
            <text x="92" y="79" textAnchor="middle" fill="#e9d5ff" fontSize="11">
              مسئول منطقه و روستاها
            </text>
          </g>
        </g>
      )}

      {/* SCENE 2: Specialized Companies send Indicators to Kamarbasteh */}
      {sceneId === 2 && (
        <g className="hr-scene-enter">
          {[
            { label: "کشاورزی", x: 75, color: "#10b981" },
            { label: "دامپروری", x: 245, color: "#f59e0b" },
            { label: "شیلات", x: 415, color: "#0ea5e9" },
            { label: "گردشگری", x: 585, color: "#a855f7" },
          ].map((c, idx) => (
            <g key={c.label}>
              <g transform={`translate(${c.x}, 50)`} className="hr-float" style={{ animationDelay: `${idx * 0.2}s` }}>
                <rect width="138" height="58" rx="14" fill="#0f172a" stroke={c.color} strokeWidth="2.5" />
                <text x="69" y="26" textAnchor="middle" fill="#f8fafc" fontSize="13" fontWeight="800">
                  شرکت {c.label}
                </text>
                <text x="69" y="45" textAnchor="middle" fill={c.color} fontSize="11" fontWeight="700">
                  شاخص‌های ۱۰۰ امتیازی
                </text>
              </g>
              <line
                x1={c.x + 69}
                y1="108"
                x2="400"
                y2="188"
                stroke={c.color}
                strokeWidth="2.5"
                strokeDasharray="7 6"
                className="hr-dash-flow"
              />
            </g>
          ))}

          {/* Receiving Kamarbasteh Hub */}
          <g transform="translate(300, 186)">
            <rect width="200" height="72" rx="18" fill="#4c1d95" stroke="#e9d5ff" strokeWidth="2.5" />
            <text x="100" y="32" textAnchor="middle" fill="#ffffff" fontSize="15" fontWeight="900">
              راهبر (کمربسته)
            </text>
            <text x="100" y="54" textAnchor="middle" fill="#ddd6fe" fontSize="11">
              دریافت شاخص‌های ارزیابی
            </text>
          </g>
        </g>
      )}

      {/* SCENE 3: Kamarbasteh creates General & Special Dossier */}
      {sceneId === 3 && (
        <g className="hr-scene-enter">
          {/* Animated Dossier Document */}
          <g transform="translate(290, 50)">
            <rect width="220" height="142" rx="16" fill="#ffffff" stroke="#10b981" strokeWidth="3" />
            <rect x="0" y="0" width="220" height="34" rx="14" fill="#059669" />
            <text x="110" y="22" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="900">
              شناسنامه عمومی و خاص روستا
            </text>
            {/* Filling lines */}
            <rect x="24" y="50" width="172" height="10" rx="5" fill="#e2e8f0" />
            <rect x="24" y="50" width="150" height="10" rx="5" fill="#10b981" className="hr-bar-grow" />
            <rect x="24" y="72" width="172" height="10" rx="5" fill="#e2e8f0" />
            <rect x="24" y="72" width="132" height="10" rx="5" fill="#0ea5e9" className="hr-bar-grow" />
            <rect x="24" y="94" width="172" height="10" rx="5" fill="#e2e8f0" />
            <rect x="24" y="94" width="160" height="10" rx="5" fill="#f59e0b" className="hr-bar-grow" />
            <text x="110" y="128" textAnchor="middle" fill="#065f46" fontSize="12" fontWeight="800">
              ثبت با حضور میدانی و دانای روستا ✓
            </text>
          </g>

          {/* Radar Scan Ring around village */}
          <circle cx="400" cy="240" r="36" fill="none" stroke="#34d399" strokeWidth="2.5" opacity="0.6" className="animate-ping" />
        </g>
      )}

      {/* SCENE 4: Companies & AI analyze village capacity & opportunities */}
      {sceneId === 4 && (
        <g className="hr-scene-enter">
          {/* AI Core Node */}
          <g transform="translate(320, 56)">
            <circle cx="80" cy="60" r="56" fill="#312e81" opacity="0.55" className="animate-pulse" />
            <rect x="0" y="24" width="160" height="72" rx="18" fill="#1e1b4b" stroke="#818cf8" strokeWidth="2.5" />
            <text x="80" y="54" textAnchor="middle" fill="#eef2ff" fontSize="14" fontWeight="900">
              تحلیل هوشمند AI
            </text>
            <text x="80" y="76" textAnchor="middle" fill="#a5b4fc" fontSize="11">
              سنجش ظرفیت و فرصت‌ها
            </text>
          </g>

          {/* Left & Right Opportunity Cards */}
          <g transform="translate(65, 92)" className="hr-float">
            <rect width="185" height="70" rx="16" fill="#064e3b" stroke="#34d399" strokeWidth="2" />
            <text x="92" y="28" textAnchor="middle" fill="#ecfdf5" fontSize="13" fontWeight="800">
              تناسب با منابع روستا
            </text>
            <text x="92" y="50" textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="900">
              تأیید ظرفیت: ۸۹٪ ✓
            </text>
          </g>
          <g transform="translate(550, 92)" className="hr-float" style={{ animationDelay: "0.35s" }}>
            <rect width="185" height="70" rx="16" fill="#451a03" stroke="#fbbf24" strokeWidth="2" />
            <text x="92" y="28" textAnchor="middle" fill="#fffbeb" fontSize="13" fontWeight="800">
              فرصت‌های سرمایه‌گذاری
            </text>
            <text x="92" y="50" textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="900">
              تأیید شرکت‌های تخصصی ✓
            </text>
          </g>

          <line x1="250" y1="126" x2="320" y2="118" stroke="#34d399" strokeWidth="2.5" strokeDasharray="6 5" className="hr-dash-flow" />
          <line x1="480" y1="118" x2="550" y2="126" stroke="#fbbf24" strokeWidth="2.5" strokeDasharray="6 5" className="hr-dash-flow" />
        </g>
      )}

      {/* SCENE 5: Project Execution, Guidance & Scoring */}
      {sceneId === 5 && (
        <g className="hr-scene-enter">
          {/* Score Dial Panel */}
          <g transform="translate(95, 62)">
            <rect width="235" height="106" rx="18" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
            <text x="118" y="28" textAnchor="middle" fill="#fef3c7" fontSize="13" fontWeight="900">
              نمره‌دهی راهبر (کمربسته)
            </text>
            <rect x="26" y="48" width="184" height="14" rx="7" fill="#334155" />
            <rect x="26" y="48" width="162" height="14" rx="7" fill="url(#emeraldGlow)" className="hr-bar-grow" />
            <circle cx="188" cy="55" r="10" fill="#fbbf24" stroke="#ffffff" strokeWidth="2" />
            <text x="118" y="88" textAnchor="middle" fill="#34d399" fontSize="16" fontWeight="900">
              امتیاز عملکرد: ۸۸ از ۱۰۰
            </text>
          </g>

          {/* Rising Project Badges */}
          <g transform="translate(455, 62)">
            <rect width="250" height="106" rx="18" fill="#064e3b" stroke="#34d399" strokeWidth="2.5" />
            <text x="125" y="28" textAnchor="middle" fill="#ecfdf5" fontSize="13" fontWeight="900">
              پیاده‌سازی طرح‌های فعال
            </text>
            <g transform="translate(24, 44)">
              <rect width="92" height="44" rx="10" fill="#047857" />
              <text x="46" y="27" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="800">
                گلخانه هوشمند
              </text>
            </g>
            <g transform="translate(132, 44)">
              <rect width="92" height="44" rx="10" fill="#0f766e" />
              <text x="46" y="27" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="800">
                بوم‌گردی و شیلات
              </text>
            </g>
          </g>
        </g>
      )}

      {/* SCENE 6: Continuous Monitoring & Self-Reliance */}
      {sceneId === 6 && (
        <g className="hr-scene-enter">
          {/* Glowing Halo */}
          <circle cx="400" cy="215" r="128" fill="none" stroke="#34d399" strokeWidth="3" opacity="0.45" className="animate-ping" />
          {/* Rising Chart Card */}
          <g transform="translate(220, 48)">
            <rect width="360" height="122" rx="20" fill="#064e3b" fillOpacity="0.92" stroke="#6ee7b7" strokeWidth="2.5" />
            <text x="180" y="30" textAnchor="middle" fill="#fef08a" fontSize="16" fontWeight="900">
              روستای خوداتکا، بهره‌ور و پایدار ✓
            </text>
            <polyline
              points="40,98 110,82 180,74 245,54 320,42"
              fill="none"
              stroke="#34d399"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {[
              [40, 98],
              [110, 82],
              [180, 74],
              [245, 54],
              [320, 42],
            ].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="5" fill="#fbbf24" stroke="#ffffff" strokeWidth="1.5" />
            ))}
            <text x="180" y="112" textAnchor="middle" fill="#d1fae5" fontSize="11" fontWeight="700">
              رشد درآمد پایدار • اشتغال‌زایی بومی • کاهش وابستگی بیرونی
            </text>
          </g>
        </g>
      )}
    </svg>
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
          // Finished final scene -> fade out automatically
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
  const totalPct = Math.min(100, ((elapsedBefore + elapsedInScene) / TOTAL_MS) * 100);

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
        className={`relative w-full max-w-4xl overflow-hidden rounded-3xl border border-emerald-400/35 bg-slate-950/92 shadow-2xl transition-transform duration-500 ${
          fadingOut ? "scale-95" : "scale-100"
        }`}
      >
        {/* Player Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-extrabold">معرفی تصویری چرخه کار سامانه طرح هزار روستا</div>
              <div className="text-[10px] text-slate-300">{scene.badge} — {scene.title}</div>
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

        {/* 2D Motion Graphic Stage */}
        <div className="relative aspect-[800/320] w-full overflow-hidden bg-slate-950">
          <SceneGraphic sceneId={sceneIdx} />

          {/* Cinema Subtitle Overlay */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
            <div className="max-w-2xl rounded-2xl border border-white/15 bg-slate-950/78 px-5 py-2.5 text-center text-xs font-bold leading-6 text-white shadow-xl backdrop-blur-md sm:text-sm">
              {scene.subtitle}
            </div>
          </div>
        </div>

        {/* Player Controls & Progress Bar */}
        <div className="space-y-3 border-t border-white/10 bg-slate-950 px-5 py-3.5 text-white">
          {/* Scrubbable Progress Bar */}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-l from-amber-300 via-emerald-400 to-teal-500 transition-all duration-100"
              style={{ width: `${totalPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Step Dots */}
            <div className="flex flex-wrap items-center gap-1.5">
              {SCENES.map((sc, i) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSceneIdx(i);
                    setElapsedInScene(0);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                    i === sceneIdx
                      ? "bg-amber-400 text-slate-950"
                      : i < sceneIdx
                      ? "bg-emerald-700/70 text-emerald-100"
                      : "bg-white/10 text-slate-300 hover:bg-white/20"
                  }`}
                >
                  {formatFaNumber(i + 1)}
                </button>
              ))}
            </div>

            {/* Playback Buttons */}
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500"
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

      {/* Inline Motion Keyframes */}
      <style jsx global>{`
        @keyframes hrFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        @keyframes hrDashFlow {
          to { stroke-dashoffset: -36; }
        }
        @keyframes hrSceneEnter {
          from { opacity: 0; transform: translateY(8px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hrBarGrow {
          from { transform: scaleX(0); transform-origin: right; }
          to { transform: scaleX(1); transform-origin: right; }
        }
        .hr-float {
          animation: hrFloat 2.8s ease-in-out infinite;
        }
        .hr-dash-flow {
          animation: hrDashFlow 1.2s linear infinite;
        }
        .hr-scene-enter {
          animation: hrSceneEnter 0.55s ease-out both;
        }
        .hr-bar-grow {
          animation: hrBarGrow 1.1s ease-out both;
        }
      `}</style>
    </div>
  );
}
