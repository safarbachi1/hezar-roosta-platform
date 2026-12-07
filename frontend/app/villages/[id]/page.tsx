"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, Calculator, Loader2, MessageSquare, Save } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  SELECTION_STATUS_LABELS,
  VALIDATION_STATUS_LABELS,
  WATER_STATUS_LABELS,
  formatFaDate,
  formatFaNumber,
} from "@/lib/persian";
import { Village } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox, ClassificationBadge, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { HorizontalBarChart } from "@/components/ui/Charts";
import { Modal } from "@/components/ui/Modal";

export default function VillageDetailPage() {
  const params = useParams<{ id: string }>();
  const villageId = params?.id;
  const { user, hasRole } = useAuth();

  const [village, setVillage] = useState<Village | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [recalculating, setRecalculating] = useState(false);

  // Review Form
  const [rating, setRating] = useState("85");
  const [recommendation, setRecommendation] = useState<"approve" | "conditional" | "reject">("approve");
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Edit Modal
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    population: 0,
    active_workforce: 0,
    water_score: 0,
    infrastructure_score: 0,
    selection_status: "candidate",
    validation_status: "draft",
  });

  const canManageVillage = hasRole([
    "holding_admin",
    "holding_exec",
    "provincial_rep",
    "company_ceo",
    "company_pm",
  ]);

  const loadVillage = useCallback(async () => {
    if (!villageId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<Village>(`/villages/${villageId}`);
      setVillage(res.data);
      setEditForm({
        population: res.data.population,
        active_workforce: res.data.active_workforce,
        water_score: res.data.water_score,
        infrastructure_score: res.data.infrastructure_score,
        selection_status: res.data.selection_status,
        validation_status: res.data.validation_status || "draft",
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت شناسنامه روستا.");
    } finally {
      setLoading(false);
    }
  }, [villageId]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadVillage();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadVillage]);

  async function handleRecalculate() {
    if (!village) return;
    setRecalculating(true);
    setError(null);
    try {
      await apiFetch(`/villages/${village.id}/recalculate-score`, { method: "POST" });
      setFeedback("امتیاز ترکیبی روستا بر اساس آخرین وزن شاخص‌ها بازمحاسبه شد.");
      await loadVillage();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بازمحاسبه امتیاز.");
    } finally {
      setRecalculating(false);
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!village) return;
    setSubmittingReview(true);
    setError(null);
    try {
      await apiFetch(`/villages/${village.id}/reviews`, {
        method: "POST",
        body: {
          rating: Number(rating),
          recommendation,
          comment,
        },
      });
      setComment("");
      setFeedback("نظر تخصصی/محلی شما با موفقیت ثبت شد.");
      await loadVillage();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت نظر.");
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!village) return;
    setSavingEdit(true);
    setError(null);
    try {
      await apiFetch(`/villages/${village.id}`, {
        method: "PUT",
        body: editForm,
      });
      setEditOpen(false);
      setFeedback("شناسنامه روستا به‌روزرسانی و امتیاز بازمحاسبه شد.");
      await loadVillage();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ویرایش شناسنامه.");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <AppShell
      title={village ? `شناسنامه جامع روستای ${village.name}` : "شناسنامه روستا"}
      subtitle={village ? `${village.code} • ${village.province?.name || ""} ${village.county ? `/ ${village.county.name}` : ""}` : ""}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            href="/villages"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <ArrowRight className="h-4 w-4" />
            فهرست روستاها
          </Link>
          <button
            type="button"
            onClick={handleRecalculate}
            disabled={recalculating || !village}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {recalculating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}
            بازمحاسبه امتیاز
          </button>
          {canManageVillage && village && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Save className="h-4 w-4" />
              ویرایش شناسنامه
            </button>
          )}
        </div>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {loading || !village ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Metrics + Metadata */}
          <Card
            title="شاخص‌های پایه، منابع و اصالت داده"
            action={
              <div className="flex flex-wrap gap-2">
                <SectorBadge sector={village.primary_sector} />
                <StatusBadge status={village.selection_status} />
                <ClassificationBadge classification={village.classification} />
              </div>
            }
          >
            <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3">
                <div className="text-[var(--text-secondary)]">امتیاز ترکیبی کل</div>
                <div className="mt-1 text-2xl font-black text-emerald-600">
                  {formatFaNumber(village.composite_score, 1)} / ۱۰۰
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3">
                <div className="text-[var(--text-secondary)]">جمعیت و نیروی کار فعال</div>
                <div className="mt-1 text-base font-bold">
                  {formatFaNumber(village.population)} نفر ({formatFaNumber(village.active_workforce)} فعال)
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3">
                <div className="text-[var(--text-secondary)]">وضعیت منابع آب و بارش</div>
                <div className="mt-1 text-base font-bold">
                  {WATER_STATUS_LABELS[village.water_status]} ({formatFaNumber(village.water_score)}٪)
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3">
                <div className="text-[var(--text-secondary)]">مختصات جغرافیایی</div>
                <div className="mt-1 font-mono text-sm font-bold" dir="ltr">
                  {village.lat}, {village.lng}
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 p-3 text-xs sm:grid-cols-4">
              <div>
                منبع داده: <strong>{village.data_source || "—"}</strong>
              </div>
              <div>
                تاریخ ثبت: <strong>{formatFaDate(village.recorded_at, true)}</strong>
              </div>
              <div>
                وضعیت اعتبارسنجی:{" "}
                <strong>{VALIDATION_STATUS_LABELS[village.validation_status || "draft"] || village.validation_status}</strong>
              </div>
              <div>
                محدودیت محیطی:{" "}
                <strong>
                  {village.environmental_limits?.water_stress ? "دارای تنش آبی" : "پایدار"}
                </strong>
              </div>
            </div>
          </Card>

          {/* Capacities Chart + Human Reviews */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="پروفایل ظرفیت‌های اقتصادی و زیرساختی (۰ تا ۱۰۰)">
              <HorizontalBarChart
                unit="امتیاز"
                data={[
                  { label: "ظرفیت کشاورزی", value: village.agriculture_capacity, color: "#059669" },
                  { label: "ظرفیت دامپروری", value: village.livestock_capacity, color: "#d97706" },
                  { label: "ظرفیت شیلات", value: village.fisheries_capacity, color: "#0284c7" },
                  { label: "ظرفیت گردشگری", value: village.tourism_capacity, color: "#7c3aed" },
                  { label: "زیرساخت و دسترسی", value: village.infrastructure_score, color: "#0d9488" },
                  { label: "دسترسی به بازار", value: village.market_access, color: "#2563eb" },
                  { label: "آمادگی اجتماعی", value: village.social_readiness, color: "#16a34a" },
                ]}
              />
            </Card>

            <Card title="نظرات انسانی و ارزیابی محلی (Human Reviews)">
              <div className="space-y-4">
                {(village.reviews || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">هنوز نظر میدانی برای این روستا ثبت نشده است.</p>
                ) : (
                  <div className="space-y-2.5">
                    {village.reviews?.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">
                            {rev.user?.name || "کارشناس"} ({rev.reviewer_role})
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                            امتیاز {formatFaNumber(rev.rating)} •{" "}
                            {rev.recommendation === "approve"
                              ? "تأیید"
                              : rev.recommendation === "conditional"
                              ? "مشروط"
                              : "عدم تأیید"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[var(--text-secondary)]">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSubmitReview} className="space-y-3 border-t border-[var(--border-color)] pt-3 text-xs">
                  <div className="font-bold">ثبت نظر کارشناسی یا راهبر محلی</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block">امتیاز (۱ تا ۱۰۰)</label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={100}
                        value={rating}
                        onChange={(e) => setRating(e.target.value)}
                        dir="ltr"
                        className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block">توصیه نهایی</label>
                      <select
                        value={recommendation}
                        onChange={(e) => setRecommendation(e.target.value as typeof recommendation)}
                        className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                      >
                        <option value="approve">تأیید جهت اجرا</option>
                        <option value="conditional">تأیید مشروط</option>
                        <option value="reject">عدم تأیید</option>
                      </select>
                    </div>
                  </div>
                  <textarea
                    required
                    minLength={3}
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="تحلیل میدانی، ظرفیت تعاونی محلی یا محدودیت‌های روستا..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {submittingReview ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
                    ثبت نظر
                  </button>
                </form>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="ویرایش شاخص‌های شناسنامه روستا">
        <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">جمعیت</label>
              <input
                type="number"
                value={editForm.population}
                onChange={(e) => setEditForm({ ...editForm, population: Number(e.target.value) })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">نیروی کار فعال</label>
              <input
                type="number"
                value={editForm.active_workforce}
                onChange={(e) => setEditForm({ ...editForm, active_workforce: Number(e.target.value) })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">امتیاز آب (۰-۱۰۰)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editForm.water_score}
                onChange={(e) => setEditForm({ ...editForm, water_score: Number(e.target.value) })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">امتیاز زیرساخت (۰-۱۰۰)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editForm.infrastructure_score}
                onChange={(e) => setEditForm({ ...editForm, infrastructure_score: Number(e.target.value) })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">وضعیت انتخاب</label>
              <select
                value={editForm.selection_status}
                onChange={(e) => setEditForm({ ...editForm, selection_status: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {Object.entries(SELECTION_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">اعتبارسنجی</label>
              <select
                value={editForm.validation_status}
                onChange={(e) => setEditForm({ ...editForm, validation_status: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {Object.entries(VALIDATION_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingEdit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700"
          >
            {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
            ذخیره تغییرات و بازمحاسبه
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
