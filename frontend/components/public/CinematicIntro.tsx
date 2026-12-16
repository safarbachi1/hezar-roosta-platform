"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

export function CinematicIntro({
  enabled,
  onComplete,
}: {
  enabled: boolean;
  onComplete: () => void;
}) {
  const [scene, setScene] = useState<0 | 1 | 2 | 3>(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const t1 = window.setTimeout(() => setScene(1), 1200);
    const t2 = window.setTimeout(() => setScene(2), 2500);
    const t3 = window.setTimeout(() => setScene(3), 3800);
    const t4 = window.setTimeout(() => setFading(true), 5300);
    const t5 = window.setTimeout(() => onComplete(), 5900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [enabled, onComplete]);

  if (!enabled) return null;

  return (
    <div
      className={`fixed inset-0 z-[2000] overflow-hidden bg-[#020b12] text-white transition-opacity duration-700 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <button
        type="button"
        onClick={onComplete}
        className="fixed top-5 left-5 z-30 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/40 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-black/65"
      >
        <X className="h-3.5 w-3.5" />
        ورود سریع به سامانه
      </button>

      {/* SCENE 0: Deep Space Atmosphere -> Zooming into Earth */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-all duration-1000 ease-in-out ${
          scene === 0 ? "scale-100 opacity-100" : "pointer-events-none scale-[2.6] opacity-0"
        }`}
      >
        <svg viewBox="0 0 1200 700" className="h-full w-full object-cover" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id="spaceBg" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#072235" />
              <stop offset="60%" stopColor="#03101a" />
              <stop offset="100%" stopColor="#010508" />
            </radialGradient>
            <radialGradient id="globeGrad" cx="42%" cy="38%" r="58%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="45%" stopColor="#0284c7" />
              <stop offset="80%" stopColor="#064e3b" />
              <stop offset="100%" stopColor="#021814" />
            </radialGradient>
            <radialGradient id="atmoGlow" cx="50%" cy="50%" r="50%">
              <stop offset="75%" stopColor="#38bdf8" stopOpacity="0" />
              <stop offset="92%" stopColor="#34d399" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="1200" height="700" fill="url(#spaceBg)" />
          {/* Stars */}
          {[
            [120, 90], [260, 170], [410, 80], [880, 110], [1040, 180], [950, 520], [190, 540], [340, 610], [790, 590], [1110, 410],
          ].map(([x, y], idx) => (
            <circle key={idx} cx={x} cy={y} r={idx % 2 === 0 ? 2 : 1.3} fill="#e0f2fe" opacity="0.8">
              <animate attributeName="opacity" values="0.3;1;0.3" dur={`${1.6 + idx * 0.2}s`} repeatCount="indefinite" />
            </circle>
          ))}
          {/* Atmosphere Ring */}
          <circle cx="600" cy="350" r="245" fill="url(#atmoGlow)" />
          {/* Earth Sphere */}
          <circle cx="600" cy="350" r="210" fill="url(#globeGrad)" stroke="#7dd3fc" strokeOpacity="0.45" strokeWidth="2" />
          {/* Continents Silhouette */}
          <path
            d="M490,255 Q545,220 615,245 Q670,270 695,335 Q655,390 595,375 Q540,360 505,310 Z"
            fill="#10b981"
            fillOpacity="0.7"
          />
          <path
            d="M575,280 L615,270 L645,295 L638,332 L605,342 L580,315 Z"
            fill="#fbbf24"
            fillOpacity="0.85"
          />
          {/* Target Pulse on Iran */}
          <circle cx="612" cy="304" r="10" fill="#fbbf24">
            <animate attributeName="r" values="6;14;6" dur="1.1s" repeatCount="indefinite" />
          </circle>
          <circle cx="612" cy="304" r="26" fill="none" stroke="#fbbf24" strokeWidth="2" strokeOpacity="0.7">
            <animate attributeName="r" values="14;36;14" dur="1.1s" repeatCount="indefinite" />
          </circle>
        </svg>
      </div>

      {/* SCENE 1: Full-Screen Topographic Iran Map + Network Pulse */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-all duration-1000 ease-in-out ${
          scene === 1
            ? "scale-100 opacity-100"
            : scene < 1
              ? "pointer-events-none scale-75 opacity-0"
              : "pointer-events-none scale-[2.4] opacity-0"
        }`}
      >
        <svg viewBox="0 0 1200 700" className="h-full w-full object-cover" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id="iranBg" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#0a332a" />
              <stop offset="100%" stopColor="#031310" />
            </radialGradient>
          </defs>
          <rect width="1200" height="700" fill="url(#iranBg)" />
          {/* Latitude / Longitude Grid */}
          {[140, 280, 420, 560].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2="1200" y2={y} stroke="#10b981" strokeOpacity="0.12" />
          ))}
          {[200, 400, 600, 800, 1000].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2="700" stroke="#10b981" strokeOpacity="0.12" />
          ))}
          {/* Stylized Iran Map */}
          <path
            d="M310,165 L405,115 L520,145 L640,120 L775,145 L875,215 L865,335 L915,445 L845,565 L715,540 L595,585 L490,515 L415,410 L335,315 Z"
            fill="#065f46"
            fillOpacity="0.75"
            stroke="#34d399"
            strokeWidth="4"
          />
          {/* Glowing Routes across Iran */}
          <path
            d="M420,190 Q540,245 600,260 T795,250 M600,260 Q575,380 545,495 M600,260 Q700,390 790,480"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2.5"
            strokeDasharray="8 6"
            opacity="0.8"
          />
          {/* Tehran Focal Hub */}
          <circle cx="575" cy="240" r="14" fill="#fbbf24" />
          <circle cx="575" cy="240" r="34" fill="none" stroke="#fbbf24" strokeWidth="2.5">
            <animate attributeName="r" values="18;48;18" dur="1.2s" repeatCount="indefinite" />
          </circle>
          {/* Provincial Nodes */}
          {[
            [405, 185], [475, 195], [530, 320], [560, 465], [755, 240], [720, 435], [450, 355],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="7" fill="#34d399" />
          ))}
        </svg>
      </div>

      {/* SCENE 2: Tehran & Alborz Foothills Aerial Zoom */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-all duration-1000 ease-in-out ${
          scene === 2
            ? "scale-100 opacity-100"
            : scene < 2
              ? "pointer-events-none scale-75 opacity-0"
              : "pointer-events-none scale-[2.2] opacity-0"
        }`}
      >
        <svg viewBox="0 0 1200 700" className="h-full w-full object-cover" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="skyTehran" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0b2938" />
              <stop offset="100%" stopColor="#0d3b32" />
            </linearGradient>
          </defs>
          <rect width="1200" height="700" fill="url(#skyTehran)" />
          {/* Alborz Mountain Range */}
          <path d="M0,370 L180,230 L340,310 L540,180 L760,290 L960,195 L1200,320 L1200,700 L0,700 Z" fill="#064e3b" />
          <path d="M490,210 L540,180 L595,215 L560,225 L525,215 Z" fill="#e2e8f0" opacity="0.85" />
          {/* Tehran Grid & Green Corridor */}
          <circle cx="600" cy="440" r="185" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="10 6" opacity="0.7" />
          <circle cx="600" cy="440" r="110" fill="#10b981" fillOpacity="0.2" stroke="#34d399" strokeWidth="2.5" />
          <path d="M250,480 Q600,390 960,490" fill="none" stroke="#38bdf8" strokeWidth="4" strokeOpacity="0.6" />
          <circle cx="600" cy="440" r="16" fill="#fbbf24" />
        </svg>
      </div>

      {/* SCENE 3: Active Agricultural Village & Farmers Working */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-all duration-1000 ease-in-out ${
          scene === 3 ? "scale-100 opacity-100" : "pointer-events-none scale-90 opacity-0"
        }`}
      >
        <svg viewBox="0 0 1200 700" className="h-full w-full object-cover" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="villageSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.85" />
              <stop offset="65%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#fef3c7" />
            </linearGradient>
          </defs>
          <rect width="1200" height="700" fill="url(#villageSky)" />
          {/* Warm Sun */}
          <circle cx="980" cy="145" r="64" fill="#fbbf24" />
          <circle cx="980" cy="145" r="95" fill="#fbbf24" fillOpacity="0.25">
            <animate attributeName="r" values="85;110;85" dur="2s" repeatCount="indefinite" />
          </circle>
          {/* Distant Hills */}
          <path d="M0,410 Q280,310 580,390 T1200,370 L1200,700 L0,700 Z" fill="#059669" />
          {/* Cultivated Green Fields */}
          <path d="M0,470 Q420,410 820,480 T1200,450 L1200,700 L0,700 Z" fill="#10b981" />
          <path d="M0,560 Q500,510 1200,575 L1200,700 L0,700 Z" fill="#047857" />
          {/* Irrigation Canal */}
          <path d="M0,540 Q520,490 1200,565" fill="none" stroke="#38bdf8" strokeWidth="14" strokeOpacity="0.75" />
          {/* Modern Agricultural Greenhouses */}
          {[140, 320].map((gx) => (
            <g key={gx}>
              <path
                d={`M${gx},490 L${gx},425 Q${gx + 65},380 ${gx + 130},425 L${gx + 130},490 Z`}
                fill="#ecfdf5"
                fillOpacity="0.8"
                stroke="#065f46"
                strokeWidth="4"
              />
              <line x1={gx + 65} y1="402" x2={gx + 65} y2="490" stroke="#047857" strokeWidth="2" />
            </g>
          ))}
          {/* Moving Tractor on Field */}
          <g>
            <animateTransform attributeName="transform" type="translate" from="-80 0" to="160 0" dur="3s" repeatCount="indefinite" />
            <rect x="640" y="455" width="58" height="28" rx="6" fill="#d97706" />
            <rect x="652" y="435" width="28" height="22" rx="4" fill="#fef3c7" stroke="#b45309" strokeWidth="3" />
            <circle cx="654" cy="488" r="14" fill="#1e293b" />
            <circle cx="688" cy="492" r="10" fill="#1e293b" />
          </g>
          {/* Active Farmers Working */}
          {[840, 910, 985].map((fx, idx) => (
            <g key={fx}>
              <circle cx={fx} cy={520 + idx * 8} r="10" fill="#fef08a" />
              <path d={`M${fx - 12},${558 + idx * 8} Q${fx},${532 + idx * 8} ${fx + 12},${558 + idx * 8} Z`} fill="#0f766e" />
              <line x1={fx + 10} y1={542 + idx * 8} x2={fx + 22} y2={562 + idx * 8} stroke="#fbbf24" strokeWidth="3" />
            </g>
          ))}
          {/* Subtle Brand Title Overlay */}
          <g transform="translate(600, 635)">
            <rect x="-240" y="-32" width="480" height="58" rx="29" fill="#064e3b" fillOpacity="0.88" stroke="#34d399" strokeWidth="2" />
            <text x="0" y="5" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900">
              طرح هزار روستا • توسعه و خوداتکایی ایران
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}
