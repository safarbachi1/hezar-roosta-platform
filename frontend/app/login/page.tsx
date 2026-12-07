"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Loader2, Lock, Mail, ShieldCheck, Users } from "lucide-react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { AlertBox, DemoBanner } from "@/components/ui/Badge";

export default function LoginPage() {
  const router = useRouter();
  const { user, login, verifyMfa } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [inlineMfaCode, setInlineMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 2 MFA Challenge state
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaUserEmail, setMfaUserEmail] = useState("");
  const [showDemoDrawer, setShowDemoDrawer] = useState(true);

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await login(identifier.trim(), password, inlineMfaCode.trim() || undefined);
      if (res.mfa_required && res.challenge_token) {
        setChallengeToken(res.challenge_token);
        setMfaUserEmail(res.user?.email || identifier);
      } else {
        router.replace("/dashboard");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ورود به سامانه.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setLoading(true);
    setError(null);
    try {
      await verifyMfa(challengeToken, mfaCode.trim());
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "کد احراز هویت دومرحله‌ای نامعتبر است.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-8 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/public"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت به درگاه عمومی مردم
          </Link>
          <button
            type="button"
            onClick={() => setShowDemoDrawer((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
          >
            <Users className="h-4 w-4" />
            {showDemoDrawer ? "پنهان کردن حساب‌های آزمایشی (Demo)" : "نمایش حساب‌های آزمایشی (Demo)"}
          </button>
        </div>

        <DemoBanner message="حساب‌های آزمایشی صرفاً برای ارزیابی نقش‌ها و محدوده‌های دسترسی RBAC+ABAC تعبیه شده‌اند." />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Login / MFA Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-xl sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-base font-black text-white shadow-md">
                  هـر
                </div>
                <div>
                  <h1 className="text-lg font-extrabold text-[var(--text-primary)]">ورود به سامانه طرح هزار روستا</h1>
                  <p className="text-xs text-[var(--text-secondary)]">احراز هویت امن مبتنی بر Sanctum + MFA</p>
                </div>
              </div>

              {error && (
                <div className="mb-4">
                  <AlertBox variant="error">{error}</AlertBox>
                </div>
              )}

              {!challengeToken ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">ایمیل یا نام کاربری</label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="admin@hezarroosta.ir"
                        dir="ltr"
                        className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2.5 pr-10 pl-3 text-left text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">رمز عبور</label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        dir="ltr"
                        className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2.5 pr-10 pl-3 text-left text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      کد TOTP / MFA (اختیاری برای ورود تک‌مرحله‌ای نقش‌های حساس)
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
                      <input
                        type="text"
                        value={inlineMfaCode}
                        onChange={(e) => setInlineMfaCode(e.target.value)}
                        placeholder="کد ۶ رقمی در صورت فعال بودن"
                        dir="ltr"
                        className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2.5 pr-10 pl-3 text-left font-mono text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    ورود به پنل
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyMfa} className="space-y-4">
                  <AlertBox variant="info" title="تأیید دومرحله‌ای (MFA)">
                    برای حساب <strong>{mfaUserEmail}</strong> چالش امنیتی صادر شد. کد ۶ رقمی TOTP یا OTP ثبت‌شده در{" "}
                    <code className="font-mono">storage/logs/laravel.log</code> را وارد کنید.
                  </AlertBox>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">کد تایید ۶ رقمی</label>
                    <input
                      type="text"
                      required
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="123456"
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                      تأیید و ورود
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChallengeToken(null);
                        setMfaCode("");
                      }}
                      className="rounded-xl border border-[var(--border-color)] px-4 py-2.5 text-xs font-semibold"
                    >
                      انصراف
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Demo Account Switcher */}
          {showDemoDrawer && (
            <div className="lg:col-span-7">
              <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                      انتخاب سریع حساب آزمایشی (Demo Account Switcher)
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      با کلیک روی هر نقش، ایمیل و رمز عبور آزمایشی در فرم ورود قرار می‌گیرد.
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    Demo Only
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setChallengeToken(null);
                        setIdentifier(acc.email);
                        setPassword(acc.password);
                        setError(null);
                      }}
                      className="flex flex-col items-start rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-right transition hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">{acc.roleLabel}</span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            acc.mfa
                              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          }`}
                        >
                          {acc.mfa ? "دارای MFA" : "ورود مستقیم"}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        {acc.name} • محدوده: {acc.scope}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-sky-700 dark:text-sky-400" dir="ltr">
                        {acc.email}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
