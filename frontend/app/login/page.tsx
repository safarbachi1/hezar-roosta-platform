"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Users } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { PublicAuthForm } from "@/components/auth/PublicAuthForm";
import { DemoBanner } from "@/components/ui/Badge";

export default function LoginPage() {
  const router = useRouter();
  const { user, isPublicOnly } = useAuth();
  const [showDemoDrawer, setShowDemoDrawer] = useState(true);
  const [prefill, setPrefill] = useState<{ identifier: string; password: string; nonce: number } | null>(null);

  useEffect(() => {
    if (user) {
      router.replace(isPublicOnly() ? "/public?profile=1" : "/dashboard");
    }
  }, [user, isPublicOnly, router]);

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
          {/* Unified Login / SMS OTP / SMS-Verified Register Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-xl sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-base font-black text-white shadow-md">
                  هـر
                </div>
                <div>
                  <h1 className="text-lg font-extrabold text-[var(--text-primary)]">ورود و عضویت در طرح هزار روستا</h1>
                  <p className="text-xs text-[var(--text-secondary)]">احراز هویت امن با رمز عبور یا کد پیامکی ۶ رقمی</p>
                </div>
              </div>

              <PublicAuthForm
                prefill={prefill}
                onSuccess={(pubOnly) => {
                  router.replace(pubOnly ? "/public?profile=1" : "/dashboard");
                }}
              />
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
                      onClick={() =>
                        setPrefill({ identifier: acc.email, password: acc.password, nonce: Date.now() })
                      }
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
