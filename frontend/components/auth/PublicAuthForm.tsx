"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquareCode,
  Phone,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatFaNumber } from "@/lib/persian";
import { GeoDivision, RegistrationFieldConfig } from "@/lib/types";
import { AlertBox } from "@/components/ui/Badge";

const EDUCATION_OPTIONS = [
  "زیر دیپلم",
  "دیپلم",
  "کاردانی",
  "کارشناسی",
  "کارشناسی ارشد",
  "دکتری تخصصی",
];

export function PublicAuthForm({
  initialTab = "password",
  prefill,
  onSuccess,
}: {
  initialTab?: "password" | "otp" | "register";
  prefill?: { identifier: string; password: string; nonce: number } | null;
  onSuccess?: (isPublicOnlyUser: boolean) => void;
}) {
  const { login, verifyMfa, registerAccount, verifySmsOtp } = useAuth();

  const [authTab, setAuthTab] = useState<"password" | "otp" | "register">(initialTab);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (!prefill) return;
    const t = window.setTimeout(() => {
      setAuthTab("password");
      setIdentifier(prefill.identifier);
      setPassword(prefill.password);
    }, 0);
    return () => window.clearTimeout(t);
  }, [prefill]);
  const [inlineMfaCode, setInlineMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Rate-limit countdown
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  // MFA challenge state
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaUserEmail, setMfaUserEmail] = useState("");

  // Login OTP state
  const [otpPhone, setOtpPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");

  // Registration dynamic fields & SMS verification step
  const [regFields, setRegFields] = useState<RegistrationFieldConfig[]>([]);
  const [regPhone, setRegPhone] = useState("");
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regOtpCode, setRegOtpCode] = useState("");
  const [regVerifiedToken, setRegVerifiedToken] = useState<string | null>(null);

  const [regName, setRegName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regNationalId, setRegNationalId] = useState("");
  const [regEducation, setRegEducation] = useState("");
  const [regPassword, setRegPassword] = useState("");

  // Cascading location for registration
  const [provinces, setProvinces] = useState<GeoDivision[]>([]);
  const [counties, setCounties] = useState<GeoDivision[]>([]);
  const [districts, setDistricts] = useState<GeoDivision[]>([]);
  const [villages, setVillages] = useState<GeoDivision[]>([]);
  const [selProvName, setSelProvName] = useState("");
  const [selCountyName, setSelCountyName] = useState("");
  const [selVillageName, setSelVillageName] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch<{ fields: RegistrationFieldConfig[] }>("/public/registration-config", { token: null }).catch(() => ({
        data: { fields: [] as RegistrationFieldConfig[] },
      })),
      apiFetch<GeoDivision[]>("/geo/provinces", { token: null }).catch(() => ({ data: [] as GeoDivision[] })),
    ]).then(([cfgRes, provRes]) => {
      setRegFields(cfgRes.data?.fields || []);
      setProvinces(provRes.data || []);
    });
  }, []);

  const fieldCfg = (key: string) =>
    regFields.find((f) => f.key === key) || { key, label: key, enabled: true, required: false };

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
        const pubOnly = (res.roles || []).length > 0 && (res.roles || []).every((r) => r === "public_user");
        onSuccess?.(pubOnly);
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
      const res = await verifyMfa(challengeToken, mfaCode.trim());
      const pubOnly = (res.roles || []).length > 0 && (res.roles || []).every((r) => r === "public_user");
      onSuccess?.(pubOnly);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "کد احراز هویت دومرحله‌ای نامعتبر است.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      const res = await apiFetch<{ sent: boolean; message: string; cooldown_seconds?: number }>("/auth/otp/request", {
        method: "POST",
        body: { phone: otpPhone.trim(), purpose: "login" },
        token: null,
      });
      setOtpSent(true);
      setCooldown(res.data?.cooldown_seconds || 45);
      setInfoMsg(res.data?.message || "کد ۶ رقمی ارسال شد.");
    } catch (err) {
      if (err instanceof ApiError && err.details?.retry_after_seconds) {
        setCooldown(Number(err.details.retry_after_seconds));
      }
      setError(err instanceof ApiError ? err.message : "خطا در ارسال کد پیامکی.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await verifySmsOtp(otpPhone.trim(), otpCode.trim());
      const pubOnly = (res.roles || []).length > 0 && (res.roles || []).every((r) => r === "public_user");
      onSuccess?.(pubOnly);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "کد پیامکی نامعتبر است.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestRegOtp(e: React.FormEvent) {
    e.preventDefault();
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      const res = await apiFetch<{ sent: boolean; message: string; cooldown_seconds?: number }>("/auth/otp/request", {
        method: "POST",
        body: { phone: regPhone.trim(), purpose: "register" },
        token: null,
      });
      setRegOtpSent(true);
      setCooldown(res.data?.cooldown_seconds || 45);
      setInfoMsg(res.data?.message || "کد ۶ رقمی تایید شماره موبایل ارسال شد.");
    } catch (err) {
      if (err instanceof ApiError && err.details?.retry_after_seconds) {
        setCooldown(Number(err.details.retry_after_seconds));
      }
      setError(err instanceof ApiError ? err.message : "خطا در ارسال کد تایید.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyRegOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ verified: boolean; verification_token: string }>("/auth/otp/verify", {
        method: "POST",
        body: { phone: regPhone.trim(), code: regOtpCode.trim(), purpose: "register" },
        token: null,
      });
      setRegVerifiedToken(res.data.verification_token);
      setInfoMsg("شماره موبایل تایید شد! اکنون مشخصات و رمز عبور خود را تکمیل کنید.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "کد تایید ۶ رقمی نادرست است.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regVerifiedToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await registerAccount({
        name: regName.trim(),
        username: regUsername.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim() || undefined,
        national_id: regNationalId.trim() || undefined,
        education: regEducation || undefined,
        province_name: selProvName || undefined,
        county_name: selCountyName || undefined,
        village_name: selVillageName || undefined,
        password: regPassword,
        verification_token: regVerifiedToken,
      });
      const pubOnly = (res.roles || []).length > 0 && (res.roles || []).every((r) => r === "public_user");
      onSuccess?.(pubOnly);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تکمیل ثبت‌نام.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {infoMsg && <AlertBox variant="success">{infoMsg}</AlertBox>}

      {!challengeToken && (
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setAuthTab("password");
              setError(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-2 transition ${
              authTab === "password" ? "bg-emerald-600 text-white shadow-xs" : "text-[var(--text-secondary)]"
            }`}
          >
            نام کاربری / رمز
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab("otp");
              setError(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-2 transition ${
              authTab === "otp" ? "bg-emerald-600 text-white shadow-xs" : "text-[var(--text-secondary)]"
            }`}
          >
            ورود با کد پیامکی
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab("register");
              setError(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-2 transition ${
              authTab === "register" ? "bg-emerald-600 text-white shadow-xs" : "text-[var(--text-secondary)]"
            }`}
          >
            ثبت‌نام جدید
          </button>
        </div>
      )}

      {challengeToken ? (
        <form onSubmit={handleVerifyMfa} className="space-y-4">
          <AlertBox variant="info" title="تأیید دومرحله‌ای (MFA)">
            برای حساب <strong>{mfaUserEmail}</strong> چالش امنیتی صادر شد. کد ۶ رقمی TOTP یا OTP را وارد کنید.
          </AlertBox>
          <input
            type="text"
            required
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="123456"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-emerald-500"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setChallengeToken(null);
                setMfaCode("");
              }}
              className="flex-1 rounded-xl border border-[var(--border-color)] px-4 py-2.5 text-xs font-bold"
            >
              بازگشت
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              تایید و ورود
            </button>
          </div>
        </form>
      ) : authTab === "password" ? (
        <form onSubmit={handleLogin} className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-semibold">ایمیل یا نام کاربری</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="username / email"
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2.5 pr-10 pl-3 text-left text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">رمز عبور</label>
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
            <label className="mb-1 block font-semibold">کد MFA (در صورت فعال بودن)</label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={inlineMfaCode}
                onChange={(e) => setInlineMfaCode(e.target.value)}
                placeholder="کد ۶ رقمی"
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
            ورود به سامانه
          </button>
        </form>
      ) : authTab === "otp" ? (
        <div className="space-y-4 text-xs">
          <form onSubmit={handleRequestLoginOtp} className="space-y-3">
            <div>
              <label className="mb-1 block font-semibold">شماره موبایل ثبت‌شده</label>
              <div className="relative">
                <Phone className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  required
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value)}
                  placeholder="09120000000"
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2.5 pr-10 pl-3 text-left font-mono text-sm outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || cooldown > 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquareCode className="h-4 w-4" />}
              {cooldown > 0
                ? `ارسال مجدد تا ${formatFaNumber(cooldown)} ثانیه دیگر`
                : otpSent
                  ? "ارسال مجدد کد ۶ رقمی"
                  : "دریافت کد تایید ۶ رقمی"}
            </button>
          </form>

          {otpSent && (
            <form onSubmit={handleVerifyLoginOtp} className="space-y-3 border-t border-[var(--border-color)] pt-3">
              <div>
                <label className="mb-1 block font-semibold">کد ۶ رقمی پیامک‌شده</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                تایید کد و ورود
              </button>
            </form>
          )}
        </div>
      ) : !regVerifiedToken ? (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            مرحله ۱ از ۲: ابتدا شماره موبایل خود را با کد ۶ رقمی پیامکی تایید کنید تا فرم ثبت‌نام و رمز عبور باز شود.
          </div>
          <form onSubmit={handleRequestRegOtp} className="space-y-3">
            <div>
              <label className="mb-1 block font-semibold">شماره موبایل *</label>
              <div className="relative">
                <Phone className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="0912..."
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2.5 pr-10 pl-3 text-left font-mono text-sm outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || cooldown > 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquareCode className="h-4 w-4" />}
              {cooldown > 0
                ? `ارسال مجدد تا ${formatFaNumber(cooldown)} ثانیه دیگر`
                : regOtpSent
                  ? "ارسال مجدد کد ۶ رقمی"
                  : "ارسال کد تایید ۶ رقمی"}
            </button>
          </form>

          {regOtpSent && (
            <form onSubmit={handleVerifyRegOtp} className="space-y-3 border-t border-[var(--border-color)] pt-3">
              <div>
                <label className="mb-1 block font-semibold">کد ۶ رقمی دریافت‌شده *</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={regOtpCode}
                  onChange={(e) => setRegOtpCode(e.target.value)}
                  placeholder="123456"
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                تایید شماره موبایل و ادامه ثبت‌نام
              </button>
            </form>
          )}
        </div>
      ) : (
        <form onSubmit={handleCompleteRegister} className="space-y-3 text-xs">
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            شماره {regPhone} تایید شد (مرحله ۲ از ۲: تکمیل پروفایل و رمز عبور)
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">نام و نام خانوادگی *</label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="نام کامل"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">نام کاربری (انگلیسی) *</label>
              <input
                type="text"
                required
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="reza_m"
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {fieldCfg("national_id").enabled && (
              <div>
                <label className="mb-1 block font-semibold">
                  کد ملی {fieldCfg("national_id").required ? "*" : "(اختیاری)"}
                </label>
                <input
                  type="text"
                  required={fieldCfg("national_id").required}
                  value={regNationalId}
                  onChange={(e) => setRegNationalId(e.target.value)}
                  placeholder="0012345678"
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                />
              </div>
            )}
            {fieldCfg("email").enabled && (
              <div>
                <label className="mb-1 block font-semibold">
                  ایمیل {fieldCfg("email").required ? "*" : "(اختیاری)"}
                </label>
                <input
                  type="email"
                  required={fieldCfg("email").required}
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="user@example.com"
                  dir="ltr"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                />
              </div>
            )}
          </div>

          {fieldCfg("education").enabled && (
            <div>
              <label className="mb-1 block font-semibold">
                میزان تحصیلات {fieldCfg("education").required ? "*" : "(اختیاری)"}
              </label>
              <select
                required={fieldCfg("education").required}
                value={regEducation}
                onChange={(e) => setRegEducation(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">انتخاب کنید...</option>
                {EDUCATION_OPTIONS.map((ed) => (
                  <option key={ed} value={ed}>
                    {ed}
                  </option>
                ))}
              </select>
            </div>
          )}

          {fieldCfg("location").enabled && (
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">
                  استان {fieldCfg("location").required ? "*" : ""}
                </label>
                <select
                  required={fieldCfg("location").required}
                  onChange={async (e) => {
                    const pid = e.target.value;
                    const p = provinces.find((x) => String(x.id) === pid);
                    setSelProvName(p?.name || "");
                    setSelCountyName("");
                    setSelVillageName("");
                    setCounties([]);
                    setDistricts([]);
                    setVillages([]);
                    if (pid) {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${pid}/children?types=2&per_page=100`, { token: null }).catch(
                        () => ({ data: [] as GeoDivision[] })
                      );
                      setCounties(res.data || []);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2"
                >
                  <option value="">استان...</option>
                  {provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">شهرستان</label>
                <select
                  disabled={!counties.length}
                  onChange={async (e) => {
                    const cid = e.target.value;
                    const c = counties.find((x) => String(x.id) === cid);
                    setSelCountyName(c?.name || "");
                    setSelVillageName("");
                    setDistricts([]);
                    setVillages([]);
                    if (cid) {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${cid}/children?types=3&per_page=100`, { token: null }).catch(
                        () => ({ data: [] as GeoDivision[] })
                      );
                      setDistricts(res.data || []);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 disabled:opacity-50"
                >
                  <option value="">شهرستان...</option>
                  {counties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">روستا / شهر</label>
                <select
                  disabled={!districts.length && !villages.length}
                  onChange={async (e) => {
                    const val = e.target.value;
                    if (val.startsWith("dist:")) {
                      const did = val.replace("dist:", "");
                      const res = await apiFetch<GeoDivision[]>(`/geo/${did}/children?types=4,5,6&per_page=200`, {
                        token: null,
                      }).catch(() => ({ data: [] as GeoDivision[] }));
                      setVillages(res.data || []);
                    } else {
                      setSelVillageName(val);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-2 disabled:opacity-50"
                >
                  <option value="">{villages.length ? "انتخاب روستا..." : "ابتدا بخش..."}</option>
                  {villages.length > 0
                    ? villages.map((v) => (
                        <option key={v.id} value={v.name}>
                          {v.name}
                        </option>
                      ))
                    : districts.map((d) => (
                        <option key={d.id} value={`dist:${d.id}`}>
                          بخش {d.name}
                        </option>
                      ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-semibold">رمز عبور (حداقل ۸ کاراکتر) *</label>
            <input
              type="password"
              required
              minLength={8}
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="••••••••"
              dir="ltr"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            تکمیل ثبت‌نام و ورود
          </button>
        </form>
      )}
    </div>
  );
}
