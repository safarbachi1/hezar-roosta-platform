"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { isStaticDemoMode } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { PublicAuthForm } from "@/components/auth/PublicAuthForm";

export default function LoginPage() {
  const router = useRouter();
  const { user, isPublicOnly, enterDemoPreview } = useAuth();
  const [showDemoDrawer, setShowDemoDrawer] = useState(true);
  const [prefill, setPrefill] = useState<{ identifier: string; password: string; nonce: number } | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [demoOnly, setDemoOnly] = useState(false);

  useEffect(() => {
    setDemoOnly(isStaticDemoMode());
  }, []);

  useEffect(() => {
    if (user) {
      router.replace(isPublicOnly() ? "/public?profile=1" : "/dashboard");
    }
  }, [user, isPublicOnly, router]);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#06241e]">
      {/* Scoped Gentle Ken Burns & Ambient Float Animations */}
      <style>{`
        @keyframes loginKenBurns {
          0% { transform: scale(1.0) translate3d(0, 0, 0); }
          50% { transform: scale(1.12) translate3d(-1.5%, -1%, 0); }
          100% { transform: scale(1.0) translate3d(0, 0, 0); }
        }
        @keyframes orbDriftA {
          0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.35; }
          50% { transform: translate(35px, -25px) scale(1.15); opacity: 0.55; }
        }
        @keyframes orbDriftB {
          0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.25; }
          50% { transform: translate(-30px, 28px) scale(1.12); opacity: 0.45; }
        }
        .animate-login-kb {
          animation: loginKenBurns 26s ease-in-out infinite;
          will-change: transform;
        }
        .animate-orb-a {
          animation: orbDriftA 14s ease-in-out infinite;
        }
        .animate-orb-b {
          animation: orbDriftB 18s ease-in-out infinite;
        }
      `}</style>

      {/* Fullscreen Animated Village Background */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/intro/village-real.jpg"
          alt="نمای روستای ایرانی"
          className="animate-login-kb h-full w-full object-cover object-center"
        />
        {/* Balanced Luminous Emerald & Warm Sunset Overlay */}
        <div className="absolute inset-0 bg-gradient-to-l from-[#072b24]/82 via-[#09382f]/64 to-[#051d18]/78" />
        {/* Soft Ambient Motion Orbs */}
        <div className="animate-orb-a absolute -top-24 right-1/4 h-96 w-96 rounded-full bg-emerald-400/25 blur-3xl" />
        <div className="animate-orb-b absolute -bottom-24 left-1/4 h-96 w-96 rounded-full bg-amber-300/25 blur-3xl" />
        {/* Subtle Vignette */}
        <div
          className="absolute inset-0"
          style={{
            background: "radial-gradient(circle at center, transparent 42%, rgba(2, 18, 15, 0.58) 100%)",
          }}
        />
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-5 lg:px-8 lg:py-7">
        {/* Top Glass Navigation Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/public"
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/45 px-4 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:bg-slate-950/70"
          >
            <ArrowRight className="h-4 w-4 text-amber-300" />
            بازگشت به درگاه عمومی مردم
          </Link>

          <button
            type="button"
            onClick={() => setShowDemoDrawer((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-amber-300/45 bg-amber-400/15 px-4 py-2 text-xs font-bold text-amber-100 backdrop-blur-md transition hover:bg-amber-400/25"
          >
            <Users className="h-4 w-4 text-amber-300" />
            {showDemoDrawer ? "پنهان کردن حساب‌های آزمایشی" : "نمایش حساب‌های آزمایشی (Demo)"}
          </button>
        </header>

        {/* Center Split Layout: Login Card + Village Showcase & Admin Accounts */}
        <main className="my-6 grid items-stretch gap-6 lg:grid-cols-12">
          {/* Login Box (Right side in RTL) */}
          <div className={showDemoDrawer ? "lg:col-span-5" : "mx-auto w-full max-w-md lg:col-span-12"}>
            <div className="flex h-full flex-col justify-between rounded-[2rem] border border-white/60 bg-white/95 p-6 text-slate-900 shadow-[0_24px_70px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-8">
              <div>
                <div className="mb-6 flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-base font-black text-white shadow-lg shadow-emerald-700/30">
                    هـر
                  </div>
                  <div>
                    <h1 className="text-lg font-black text-slate-900">ورود و عضویت در طرح هزار روستا</h1>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                      احراز هویت امن با رمز عبور یا کد پیامکی ۶ رقمی
                    </p>
                  </div>
                </div>

                {demoOnly && (
                  <div className="mb-4 space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-xs leading-6 text-emerald-950">
                    <div>
                      <div className="font-extrabold">نسخه پیش‌نمایش عمومی (Demo Preview)</div>
                      <p className="mt-0.5 text-[11px] text-emerald-900/90">
                        سرور Backend روی این آدرس Vercel متصل نیست. برای مشاهده ظاهر، منوها و بخش‌های پنل مدیریت بدون نیاز به رمز و MFA از دکمه زیر استفاده کنید.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        enterDemoPreview();
                        router.replace("/dashboard");
                      }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:bg-emerald-700"
                    >
                      <Sparkles className="h-4 w-4 text-amber-300" />
                      ورود به نسخه پیش‌نمایش پنل (بدون نیاز به MFA)
                    </button>
                  </div>
                )}

                <div className={demoOnly ? "pointer-events-none select-none opacity-55" : ""}>
                  <PublicAuthForm
                    prefill={prefill}
                    onSuccess={(pubOnly) => {
                      router.replace(pubOnly ? "/public?profile=1" : "/dashboard");
                    }}
                  />
                </div>
              </div>

              {/* Compact Security Trust Strip */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 pt-4 text-[10px] font-bold text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Sanctum + MFA
                </span>
                <span className="h-3 w-px bg-slate-200" />
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5 text-sky-600" />
                  دسترسی RBAC + ABAC
                </span>
                <span className="h-3 w-px bg-slate-200" />
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                  ثبت ممیزی امنیتی
                </span>
              </div>
            </div>
          </div>

          {/* Showcase Village Header + Frosted Dark Admin/Demo Accounts Switcher */}
          {showDemoDrawer && (
            <div className="flex flex-col gap-4 lg:col-span-7">
              {/* Scenic Brand Banner */}
              <div className="rounded-[2rem] border border-white/20 bg-slate-950/45 p-5 text-white backdrop-blur-xl sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-3 py-1 text-[10px] font-bold text-emerald-200">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      هلدینگ اقتصاد مردمی • سامانه یکپارچه راهبری و عملیات
                    </div>
                    <h2 className="text-xl font-black tracking-tight sm:text-2xl">
                      از دل روستا تا <span className="text-amber-300">اقتصاد پایدار ایران</span>
                    </h2>
                    <p className="max-w-lg text-xs leading-relaxed text-slate-200/90">
                      با انتخاب هر نقش آزمایشی، ایمیل و رمز عبور آن به‌صورت خودکار در فرم ورود قرار می‌گیرد تا دسترسی‌های هلدینگ، شرکت‌ها، استان و کمربسته را بررسی کنید.
                    </p>
                  </div>
                  <span className="rounded-full border border-amber-300/40 bg-amber-400/20 px-3 py-1 text-[10px] font-bold text-amber-200">
                    محیط آزمایشی (Demo)
                  </span>
                </div>
              </div>

              {/* Glassmorphic Demo Accounts Grid */}
              <div className="flex-1 rounded-[2rem] border border-white/20 bg-slate-950/55 p-5 text-white backdrop-blur-2xl sm:p-6">
                <div className="mb-3.5 flex items-center justify-between text-xs">
                  <span className="font-extrabold text-white">انتخاب سریع حساب‌های مدیریتی و عملیاتی</span>
                  <span className="text-[11px] text-emerald-200/90">کلیک برای تکمیل خودکار فرم</span>
                </div>

                <div className="grid max-h-[360px] gap-2.5 overflow-y-auto pl-1 sm:grid-cols-2">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const isSelected = selectedEmail === acc.email;
                    return (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          setSelectedEmail(acc.email);
                          setPrefill({ identifier: acc.email, password: acc.password, nonce: Date.now() });
                        }}
                        className={`group flex flex-col items-start rounded-2xl border p-3.5 text-right transition-all duration-200 hover:-translate-y-0.5 ${
                          isSelected
                            ? "border-amber-300 bg-white/20 shadow-[0_0_24px_rgba(251,191,36,0.25)]"
                            : "border-white/15 bg-white/8 hover:border-emerald-300/60 hover:bg-white/15"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-white">{acc.roleLabel}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${
                              acc.mfa
                                ? "bg-indigo-500/35 text-indigo-100 ring-1 ring-indigo-300/40"
                                : "bg-emerald-500/30 text-emerald-100 ring-1 ring-emerald-300/40"
                            }`}
                          >
                            {acc.mfa ? "دارای MFA" : "ورود مستقیم"}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-200/90">
                          {acc.name} • {acc.scope}
                        </div>
                        <div className="mt-1.5 font-mono text-[10px] text-amber-200/95" dir="ltr">
                          {acc.email}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Minimal Footer */}
        <footer className="text-center text-[11px] font-medium text-white/70">
          سامانه جامع طرح هزار روستا • توسعه، شفافیت و خوداتکایی پایدار روستاهای ایران
        </footer>
      </div>
    </div>
  );
}
