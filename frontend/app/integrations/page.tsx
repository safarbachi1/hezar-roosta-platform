"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, CheckCircle2, Loader2, MessageSquare, Save, ShieldCheck, Zap } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABELS } from "@/lib/persian";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

interface EventRule {
  event: string;
  label: string;
  roles: string[];
  sms: boolean;
  in_app: boolean;
}

interface IntegrationsConfig {
  sms_provider: "kavenegar" | "melipayamak";
  kavenegar: {
    enabled: boolean;
    has_api_key: boolean;
    api_key_masked: string;
    sender_line: string;
    otp_template: string;
    event_rules: EventRule[];
  };
  melipayamak: {
    enabled: boolean;
    username: string;
    has_password?: boolean;
    has_api_key?: boolean;
    api_key_masked?: string;
    sender_line: string;
    otp_body_id: string;
  };
  openai: {
    enabled: boolean;
    has_api_key: boolean;
    api_key_masked: string;
    base_url: string;
    model: string;
    temperature: number;
    anonymize_pii: boolean;
  };
  available_ai_models?: Array<{ id: string; label: string; provider?: string }>;
}

export default function IntegrationsPage() {
  const { user, hasRole } = useAuth();
  const [config, setConfig] = useState<IntegrationsConfig | null>(null);
  const [kavKey, setKavKey] = useState("");
  const [meliKey, setMeliKey] = useState("");
  const [meliPass, setMeliPass] = useState("");
  const [openKey, setOpenKey] = useState("");
  const [testPhone, setTestPhone] = useState("09120000000");
  const [introEnabled, setIntroEnabled] = useState(true);
  const [adminSplashMode, setAdminSplashMode] = useState<"every_visit" | "once_per_session" | "disabled">("every_visit");
  const [savingIntro, setSavingIntro] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingKav, setTestingKav] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canEdit = hasRole("holding_admin");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, portalRes] = await Promise.all([
        apiFetch<IntegrationsConfig>("/iam/settings/integrations"),
        apiFetch<{ intro_enabled: boolean; admin_splash_mode?: "every_visit" | "once_per_session" | "disabled" }>("/public/portal-config").catch(() => ({
          data: { intro_enabled: true, admin_splash_mode: "every_visit" as const },
        })),
      ]);
      setConfig(res.data);
      setIntroEnabled(Boolean(portalRes.data?.intro_enabled ?? true));
      setAdminSplashMode(portalRes.data?.admin_splash_mode || "every_visit");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری تنظیمات یکپارچه‌سازی.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadSettings]);

  async function handleSave() {
    if (!config) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<IntegrationsConfig>("/iam/settings/integrations", {
        method: "PUT",
        body: {
          sms_provider: config.sms_provider || "kavenegar",
          kavenegar: {
            enabled: config.kavenegar.enabled,
            api_key: kavKey.trim() || undefined,
            sender_line: config.kavenegar.sender_line,
            otp_template: config.kavenegar.otp_template,
            event_rules: config.kavenegar.event_rules,
          },
          melipayamak: {
            enabled: Boolean(config.melipayamak?.enabled),
            username: config.melipayamak?.username || "",
            password: meliPass.trim() || undefined,
            api_key: meliKey.trim() || undefined,
            sender_line: config.melipayamak?.sender_line || "",
            otp_body_id: config.melipayamak?.otp_body_id || "",
          },
          openai: {
            enabled: config.openai.enabled,
            api_key: openKey.trim() || undefined,
            base_url: config.openai.base_url,
            model: config.openai.model,
            temperature: config.openai.temperature,
          },
        },
      });
      setConfig(res.data);
      setKavKey("");
      setMeliKey("");
      setMeliPass("");
      setOpenKey("");
      setFeedback("تنظیمات درگاه پیامکی (کاوه‌نگار / ملی‌پیامک)، قوانین نقش‌ها و هوش مصنوعی با رمزنگاری کلیدها ذخیره شد.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ذخیره تنظیمات.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestKavenegar() {
    setTestingKav(true);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>("/iam/settings/test-kavenegar", {
        method: "POST",
        body: { test_phone: testPhone, provider: config?.sms_provider || "kavenegar" },
      });
      setFeedback(res.data.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در آزمون درگاه کاوه‌نگار.");
    } finally {
      setTestingKav(false);
    }
  }

  async function handleTestOpenAi() {
    setTestingAi(true);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>("/iam/settings/test-openai", {
        method: "POST",
      });
      setFeedback(res.data.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در آزمون سرویس هوش مصنوعی.");
    } finally {
      setTestingAi(false);
    }
  }

  function toggleEventRole(eventIdx: number, roleKey: string) {
    if (!config || !canEdit) return;
    const rules = [...config.kavenegar.event_rules];
    const current = rules[eventIdx];
    const nextRoles = current.roles.includes(roleKey)
      ? current.roles.filter((r) => r !== roleKey)
      : [...current.roles, roleKey];
    rules[eventIdx] = { ...current, roles: nextRoles };
    setConfig({ ...config, kavenegar: { ...config.kavenegar, event_rules: rules } });
  }

  function toggleEventChannel(eventIdx: number, channel: "sms" | "in_app") {
    if (!config || !canEdit) return;
    const rules = [...config.kavenegar.event_rules];
    rules[eventIdx] = { ...rules[eventIdx], [channel]: !rules[eventIdx][channel] };
    setConfig({ ...config, kavenegar: { ...config.kavenegar, event_rules: rules } });
  }

  return (
    <AppShell
      title="تنظیمات یکپارچه‌سازی پیامک (کاوه‌نگار) و هوش مصنوعی (OpenAI)"
      subtitle="پیکربندی کلیدهای رمزنگاری‌شده API، ماتریس ارسال پیامک و اعلان به نقش‌ها، و مرز امنیتی مدل زبانی"
      actions={
        canEdit && config && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            ذخیره تنظیمات یکپارچه‌سازی
          </button>
        )
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {loading || !config ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Kavenegar & Melipayamak SMS Gateway + Role Event Matrix */}
          <Card
            title="پیکربندی درگاه‌های پیامکی (کاوه‌نگار و ملی‌پیامک)"
            subtitle="کلید API و رمز عبور در پایگاه داده با رمزنگاری استاندارد ذخیره می‌شود و در خروجی نمایش داده نمی‌شود"
            action={
              <div className="flex items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[11px] font-bold">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setConfig({ ...config, sms_provider: "kavenegar" })}
                    className={`px-3 py-1 transition ${
                      (config.sms_provider || "kavenegar") === "kavenegar"
                        ? "bg-emerald-600 text-white"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    کاوه‌نگار
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setConfig({ ...config, sms_provider: "melipayamak" })}
                    className={`px-3 py-1 transition ${
                      config.sms_provider === "melipayamak"
                        ? "bg-emerald-600 text-white"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    ملی‌پیامک
                  </button>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    (config.sms_provider === "melipayamak" ? config.melipayamak?.enabled : config.kavenegar.enabled)
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {(config.sms_provider === "melipayamak" ? config.melipayamak?.enabled : config.kavenegar.enabled)
                    ? "درگاه فعال"
                    : "حالت شبیه‌ساز محلی"}
                </span>
              </div>
            }
          >
            <div className="space-y-5 text-xs">
              {config.sms_provider === "melipayamak" ? (
                <div className="grid gap-4 md:grid-cols-5">
                  <label className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-bold">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={Boolean(config.melipayamak?.enabled)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          melipayamak: { ...(config.melipayamak || {}), enabled: e.target.checked },
                        })
                      }
                      className="accent-emerald-600"
                    />
                    فعال‌سازی ملی‌پیامک
                  </label>
                  <div>
                    <label className="mb-1 block font-semibold">نام کاربری ملی‌پیامک</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={config.melipayamak?.username || ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          melipayamak: { ...(config.melipayamak || {}), username: e.target.value },
                        })
                      }
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">رمز عبور / API Key</label>
                    <input
                      type="password"
                      disabled={!canEdit}
                      value={meliKey || meliPass}
                      onChange={(e) => {
                        setMeliKey(e.target.value);
                        setMeliPass(e.target.value);
                      }}
                      placeholder={config.melipayamak?.has_api_key ? config.melipayamak.api_key_masked : "کلید یا رمز..."}
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">شماره خط ارسال‌کننده</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={config.melipayamak?.sender_line || ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          melipayamak: { ...(config.melipayamak || {}), sender_line: e.target.value },
                        })
                      }
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">کد الگوی خدماتی (BodyId)</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={config.melipayamak?.otp_body_id || ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          melipayamak: { ...(config.melipayamak || {}), otp_body_id: e.target.value },
                        })
                      }
                      dir="ltr"
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-4">
                <label className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-bold">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.kavenegar.enabled}
                    onChange={(e) =>
                      setConfig({ ...config, kavenegar: { ...config.kavenegar, enabled: e.target.checked } })
                    }
                    className="accent-emerald-600"
                  />
                  فعال‌سازی ارسال واقعی پیامک
                </label>

                <div>
                  <label className="mb-1 block font-semibold">کلید API کاوه‌نگار</label>
                  <input
                    type="password"
                    disabled={!canEdit}
                    value={kavKey}
                    onChange={(e) => setKavKey(e.target.value)}
                    placeholder={config.kavenegar.has_api_key ? config.kavenegar.api_key_masked : "کلید جدید را وارد کنید..."}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">خط ارسال‌کننده</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={config.kavenegar.sender_line}
                    onChange={(e) =>
                      setConfig({ ...config, kavenegar: { ...config.kavenegar, sender_line: e.target.value } })
                    }
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">نام الگوی Verify / OTP</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={config.kavenegar.otp_template}
                    onChange={(e) =>
                      setConfig({ ...config, kavenegar: { ...config.kavenegar, otp_template: e.target.value } })
                    }
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>
              </div>
              )}

              {/* Event -> Role Notification Matrix */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold text-[var(--text-primary)]">
                  <MessageSquare className="h-4 w-4 text-sky-600" />
                  ماتریس تنظیم رویدادهای پیامک و اعلان بر اساس نقش‌ها
                </div>
                <div className="overflow-x-auto rounded-2xl border border-[var(--border-color)]">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="py-2.5 px-3">رویداد مهم سامانه</th>
                        <th className="py-2.5 px-3">پیامک (SMS)</th>
                        <th className="py-2.5 px-3">اعلان پنل</th>
                        <th className="py-2.5 px-3">نقش‌های دریافت‌کننده</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]">
                      {config.kavenegar.event_rules.map((rule, idx) => (
                        <tr key={rule.event}>
                          <td className="py-3 px-3 font-bold">{rule.label}</td>
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={rule.sms}
                              onChange={() => toggleEventChannel(idx, "sms")}
                              className="accent-emerald-600"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={rule.in_app}
                              onChange={() => toggleEventChannel(idx, "in_app")}
                              className="accent-sky-600"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1.5">
                              {Object.entries(ROLE_LABELS).map(([rKey, rLabel]) => {
                                const active = rule.roles.includes(rKey);
                                return (
                                  <button
                                    key={rKey}
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => toggleEventRole(idx, rKey)}
                                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                                      active
                                        ? "bg-emerald-600 text-white"
                                        : "border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                                    }`}
                                  >
                                    {rLabel}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-color)] pt-3">
                  <input
                    type="text"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    dir="ltr"
                    placeholder="09120000000"
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleTestKavenegar}
                    disabled={testingKav}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 font-bold text-white hover:bg-sky-700"
                  >
                    {testingKav ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                    آزمون اتصال {config.sms_provider === "melipayamak" ? "ملی‌پیامک" : "کاوه‌نگار"}
                  </button>
                </div>
              )}
            </div>
          </Card>

          {/* OpenAI / ChatGPT & Secure RAG Boundary */}
          <Card
            title="پیکربندی سرویس هوش مصنوعی (OpenAI / ChatGPT و موتور تحلیل بومی)"
            subtitle="کلیه داده‌های هویتی و مالی محرمانه پیش از ارسال به مدل خارجی به‌صورت اجباری ناشناس‌سازی می‌شوند"
            action={
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                ناشناس‌سازی اجباری PII فعال
              </span>
            }
          >
            <div className="space-y-4 text-xs">
              <div className="grid gap-4 md:grid-cols-4">
                <label className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-bold">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.openai.enabled}
                    onChange={(e) =>
                      setConfig({ ...config, openai: { ...config.openai, enabled: e.target.checked } })
                    }
                    className="accent-indigo-600"
                  />
                  فعال‌سازی اتصال OpenAI خارجی
                </label>

                <div>
                  <label className="mb-1 block font-semibold">کلید API OpenAI</label>
                  <input
                    type="password"
                    disabled={!canEdit}
                    value={openKey}
                    onChange={(e) => setOpenKey(e.target.value)}
                    placeholder={config.openai.has_api_key ? config.openai.api_key_masked : "sk-..."}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">مدل زبانی (Model)</label>
                  <select
                    disabled={!canEdit}
                    value={config.openai.model}
                    onChange={(e) => setConfig({ ...config, openai: { ...config.openai, model: e.target.value } })}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  >
                    {(config.available_ai_models && config.available_ai_models.length > 0
                      ? config.available_ai_models
                      : [
                          { id: "gpt-5.2", label: "GPT-5.2 (پرچمدار جدید OpenAI)" },
                          { id: "gpt-5", label: "GPT-5 (تحلیل و استدلال عمیق)" },
                          { id: "gpt-5-mini", label: "GPT-5 Mini (پیشنهادی برای RAG)" },
                          { id: "gpt-5-nano", label: "GPT-5 Nano (فوق‌سریع)" },
                          { id: "o4-mini", label: "o4-mini (استدلال تحلیلی)" },
                          { id: "gpt-4.1", label: "GPT-4.1 (نسل قبلی)" },
                          { id: "gpt-4.1-mini", label: "GPT-4.1 Mini (نسل قبلی)" },
                          { id: "local-secure-rag", label: "موتور بومی Secure RAG" },
                        ]
                    ).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">آدرس Endpoint (Base URL)</label>
                  <input
                    type="url"
                    disabled={!canEdit}
                    value={config.openai.base_url}
                    onChange={(e) => setConfig({ ...config, openai: { ...config.openai, base_url: e.target.value } })}
                    dir="ltr"
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-800 dark:bg-emerald-950/20">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>
                    پروتکل امنیتی: پیش از بازیابی اسناد در RAG، مجوز RBAC/ABAC بررسی می‌شود و داده‌های حساس به مدل
                    خارجی بدون ناشناس‌سازی ارسال نمی‌شوند.
                  </span>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleTestOpenAi}
                    disabled={testingAi}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white hover:bg-indigo-700"
                  >
                    {testingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
                    آزمون اتصال سرویس AI
                  </button>
                )}
              </div>
            </div>
          </Card>

          {/* Public Portal Cinematic Intro Toggle */}
          <Card
            title="تنظیمات تجربه ورود درگاه عمومی مردم"
            subtitle="کنترل نمایش انیمیشن سینمایی ورود (از جو زمین تا نقشه ایران، تهران و روستای فعال کشاورزی)"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  disabled={!canEdit || savingIntro}
                  checked={introEnabled}
                  onChange={async (e) => {
                    const nextVal = e.target.checked;
                    setIntroEnabled(nextVal);
                    setSavingIntro(true);
                    try {
                      await apiFetch("/iam/settings/portal-config", {
                        method: "PUT",
                        body: { intro_enabled: nextVal },
                      });
                      setFeedback(
                        nextVal
                          ? "انیمیشن سینمایی ورود به درگاه عمومی فعال شد."
                          : "انیمیشن سینمایی ورود به درگاه عمومی غیرفعال شد."
                      );
                    } catch (err) {
                      setError(err instanceof ApiError ? err.message : "خطا در ذخیره تنظیمات انیمیشن ورود.");
                    } finally {
                      setSavingIntro(false);
                    }
                  }}
                  className="accent-emerald-600"
                />
                نمایش انیمیشن سینمایی ورود هنگام باز شدن صفحه اصلی درگاه عمومی
              </label>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                {introEnabled ? "فعال" : "غیرفعال"}
              </span>
            </div>

            <div className="mt-5 border-t border-[var(--border-color)] pt-4 text-xs">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-[var(--text-primary)]">
                    نحوه نمایش موشن‌گرافیک معرفی سامانه در پنل مدیریت (اسپلش‌اسکرین)
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    تعیین کنید معرفی ۹ پرده‌ای چرخه کار سامانه در هر بار ورود به داشبورد نمایش داده شود یا فقط یک‌بار در نشست.
                  </div>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { id: "every_visit" as const, label: "هر بار ورود به داشبورد", desc: "نمایش در هر بار باز کردن داشبورد (پیش‌فرض)" },
                  { id: "once_per_session" as const, label: "فقط یک‌بار در هر نشست", desc: "تا بسته شدن تب مرورگر فقط یک‌بار نمایش داده شود" },
                  { id: "disabled" as const, label: "غیرفعال (فقط پخش دستی)", desc: "صرفاً از دکمه «معرفی سامانه» در نوار بالا پخش شود" },
                ].map((opt) => {
                  const active = adminSplashMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!canEdit || savingIntro}
                      onClick={async () => {
                        setAdminSplashMode(opt.id);
                        setSavingIntro(true);
                        setError(null);
                        try {
                          await apiFetch("/iam/settings/portal-config", {
                            method: "PUT",
                            body: { admin_splash_mode: opt.id },
                          });
                          setFeedback(`حالت نمایش اسپلش‌اسکرین پنل مدیریت روی «${opt.label}» ذخیره شد.`);
                        } catch (err) {
                          setError(err instanceof ApiError ? err.message : "خطا در ذخیره حالت نمایش اسپلش‌اسکرین.");
                        } finally {
                          setSavingIntro(false);
                        }
                      }}
                      className={`rounded-xl border p-3 text-right transition ${
                        active
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                          : "border-[var(--border-color)] bg-[var(--bg-canvas)] hover:border-emerald-300"
                      }`}
                    >
                      <div className={`font-extrabold ${active ? "text-emerald-800 dark:text-emerald-300" : "text-[var(--text-primary)]"}`}>
                        {opt.label}
                      </div>
                      <div className="mt-1 text-[10px] text-[var(--text-secondary)]">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
