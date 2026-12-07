"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Check, Clock, Headphones, Loader2, Plus, Send, UserCheck } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  formatFaDate,
  formatFaNumber,
} from "@/lib/persian";
import { NotificationItem, SlaMetrics, Ticket, User as PlatformUser } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

export default function SupportPage() {
  const { user, hasRole } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [sla, setSla] = useState<SlaMetrics | null>(null);
  const [usersList, setUsersList] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create Ticket Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newCategory, setNewCategory] = useState<"technical" | "financial" | "governance" | "field" | "complaint">("technical");
  const [newPriority, setNewPriority] = useState<"urgent" | "normal" | "suggestion">("normal");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  // Reply & Assign
  const [replyBody, setReplyBody] = useState("");
  const [assignUserId, setAssignUserId] = useState("");

  const canAssign = hasRole(["holding_admin", "holding_exec", "support_agent", "company_ceo"]);

  const loadSupportData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, sRes, nRes] = await Promise.all([
        apiFetch<Ticket[]>("/tickets?per_page=30"),
        apiFetch<SlaMetrics>("/tickets/metrics/sla"),
        apiFetch<NotificationItem[]>("/notifications?per_page=30"),
      ]);
      const tList = tRes.data || [];
      setTickets(tList);
      setSla(sRes.data);
      setNotifications(nRes.data || []);
      if (tList.length > 0 && !selectedTicket) {
        const detail = await apiFetch<Ticket>(`/tickets/${tList[0].id}`);
        setSelectedTicket(detail.data);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری مرکز پشتیبانی.");
    } finally {
      setLoading(false);
    }
  }, [selectedTicket]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadSupportData();
      if (canAssign) {
        apiFetch<PlatformUser[]>("/iam/users?per_page=50")
          .then((res) => setUsersList(res.data || []))
          .catch(() => {});
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, canAssign, loadSupportData]);

  async function selectTicket(id: number) {
    try {
      const res = await apiFetch<Ticket>(`/tickets/${id}`);
      setSelectedTicket(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت تیکت.");
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<Ticket>("/tickets", {
        method: "POST",
        body: {
          category: newCategory,
          priority: newPriority,
          subject: newSubject,
          description: newDesc,
        },
      });
      setCreateOpen(false);
      setNewSubject("");
      setNewDesc("");
      setFeedback(`تیکت ${res.data.ticket_code} با مهلت SLA خودکار ثبت شد.`);
      await loadSupportData();
      await selectTicket(res.data.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت تیکت.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    try {
      await apiFetch(`/tickets/${selectedTicket.id}/messages`, {
        method: "POST",
        body: { body: replyBody.trim() },
      });
      setReplyBody("");
      await selectTicket(selectedTicket.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ارسال پیام.");
    }
  }

  async function handleAssignTicket() {
    if (!selectedTicket || !assignUserId) return;
    try {
      await apiFetch(`/tickets/${selectedTicket.id}/assign`, {
        method: "POST",
        body: { assignee_id: Number(assignUserId) },
      });
      setFeedback("تیکت با موفقیت ارجاع شد و اعلان SLA برای مسئول ارسال گردید.");
      await Promise.all([loadSupportData(), selectTicket(selectedTicket.id)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ارجاع تیکت.");
    }
  }

  async function handleUpdateStatus(status: Ticket["status"]) {
    if (!selectedTicket) return;
    try {
      await apiFetch(`/tickets/${selectedTicket.id}/status`, {
        method: "PATCH",
        body: { status },
      });
      await Promise.all([loadSupportData(), selectTicket(selectedTicket.id)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تغییر وضعیت تیکت.");
    }
  }

  async function handleMarkNotificationRead(id: number) {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "POST" });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, status: "read" } : n)));
    } catch {
      // ignore
    }
  }

  return (
    <AppShell
      title="مرکز پشتیبانی، تیکتینگ SLA و اعلان‌ها"
      subtitle="ثبت تیکت، ارجاع بین‌واحدی با مهلت پاسخ‌گویی (SLA) و پیگیری اعلان‌های سامانه"
      actions={
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          ثبت تیکت جدید
        </button>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {/* SLA Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="کل تیکت‌ها"
          value={sla ? formatFaNumber(sla.total_tickets) : "..."}
          hint={`${sla ? formatFaNumber(sla.open_tickets) : 0} تیکت باز`}
          icon={<Headphones className="h-5 w-5" />}
          accent="sky"
        />
        <StatCard
          label="نرخ پایبندی به SLA"
          value={sla ? `${formatFaNumber(sla.on_time_rate_pct, 1)}٪` : "..."}
          hint={`${sla ? formatFaNumber(sla.overdue_tickets) : 0} مورد تأخیر`}
          icon={<Clock className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="تیکت‌های حل‌شده"
          value={sla ? formatFaNumber(sla.resolved_tickets) : "..."}
          icon={<Check className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="میانگین زمان حل (ساعت)"
          value={sla ? formatFaNumber(sla.avg_resolution_hours, 1) : "..."}
          icon={<Bell className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Ticket List + Thread */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5" title="فهرست تیکت‌ها">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
            </div>
          ) : tickets.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-secondary)]">تیکتی ثبت نشده است.</p>
          ) : (
            <div className="space-y-2.5">
              {tickets.map((t) => {
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectTicket(t.id)}
                    className={`w-full rounded-2xl border p-3.5 text-right text-xs transition ${
                      active
                        ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                        : "border-[var(--border-color)] bg-[var(--bg-canvas)] hover:border-sky-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sky-700 dark:text-sky-300">{t.ticket_code}</span>
                      <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold">
                        {TICKET_PRIORITY_LABELS[t.priority]} • {TICKET_STATUS_LABELS[t.status]}
                      </span>
                    </div>
                    <div className="mt-1.5 font-bold text-[var(--text-primary)]">{t.subject}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>{TICKET_CATEGORY_LABELS[t.category]}</span>
                      {t.sla_deadline && <span>مهلت: {formatFaDate(t.sla_deadline, true)}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          className="lg:col-span-7"
          title={selectedTicket ? `${selectedTicket.ticket_code} — ${selectedTicket.subject}` : "جزئیات تیکت"}
          subtitle={
            selectedTicket
              ? `ایجادکننده: ${selectedTicket.creator?.name || "—"} • مسئول فعلی: ${
                  selectedTicket.assignee?.name || "تعیین‌نشده"
                }`
              : ""
          }
        >
          {!selectedTicket ? (
            <p className="py-10 text-center text-xs text-[var(--text-secondary)]">یک تیکت را از فهرست انتخاب کنید.</p>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 leading-6">{selectedTicket.description}</div>

              {/* Assign + Status Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 p-3">
                {canAssign && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={assignUserId}
                      onChange={(e) => setAssignUserId(e.target.value)}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                    >
                      <option value="">ارجاع به کارشناس...</option>
                      {usersList.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAssignTicket}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white"
                    >
                      <UserCheck className="h-3.5 w-3.5" /> ارجاع
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <span>تغییر وضعیت:</span>
                  <select
                    value={selectedTicket.status}
                    onChange={(e) => handleUpdateStatus(e.target.value as Ticket["status"])}
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-bold"
                  >
                    {Object.entries(TICKET_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Messages Thread */}
              <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
                {(selectedTicket.messages || []).length === 0 && (
                  <p className="text-center text-[var(--text-secondary)]">هنوز پاسخی ثبت نشده است.</p>
                )}
                {(selectedTicket.messages || []).map((msg) => (
                  <div key={msg.id} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
                    <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{msg.sender?.name || "کاربر"}</strong>
                      <span>{formatFaDate(msg.created_at, true)}</span>
                    </div>
                    <p className="mt-1 leading-6">{msg.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendReply} className="flex gap-2">
                <input
                  type="text"
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="پاسخ یا پیگیری خود را بنویسید..."
                  className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2"
                />
                <button
                  type="submit"
                  disabled={!replyBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> ارسال
                </button>
              </form>
            </div>
          )}
        </Card>
      </div>

      {/* Notifications Center */}
      <Card title="مرکز اعلان‌های کاربر" subtitle="با کلیک روی «خوانده شد»، وضعیت اعلان در سرور ثبت می‌شود">
        {notifications.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">اعلانی موجود نیست.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                  n.status === "unread"
                    ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                    : "border-[var(--border-color)] bg-[var(--bg-canvas)]"
                }`}
              >
                <div>
                  <div className="font-bold">{n.title}</div>
                  <p className="mt-1 text-[var(--text-secondary)]">{n.body}</p>
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {formatFaDate(n.created_at, true)}
                  </div>
                </div>
                {n.status === "unread" && (
                  <button
                    type="button"
                    onClick={() => handleMarkNotificationRead(n.id)}
                    className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    خوانده شد
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Create Ticket Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="ثبت تیکت پشتیبانی جدید">
        <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">دسته‌بندی</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as typeof newCategory)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {Object.entries(TICKET_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">اولویت (تعیین‌کننده SLA)</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as typeof newPriority)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {Object.entries(TICKET_PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">موضوع *</label>
            <input
              required
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">شرح درخواست *</label>
            <textarea
              required
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white"
          >
            {creating && <Loader2 className="h-4 w-4 animate-spin" />}
            ثبت تیکت
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
