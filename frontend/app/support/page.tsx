"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Check,
  Clock,
  Headphones,
  Loader2,
  Mail,
  Megaphone,
  Plus,
  Send,
  UserCheck,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  ROLE_LABELS,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  formatFaDate,
  formatFaNumber,
} from "@/lib/persian";
import {
  InternalMessage,
  NotificationItem,
  Organization,
  Province,
  SlaMetrics,
  Ticket,
  User as PlatformUser,
} from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

type SupportTab = "tickets" | "messages" | "notifications";

export default function SupportPage() {
  const { user, hasRole } = useAuth();
  const [tab, setTab] = useState<SupportTab>("tickets");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<InternalMessage[]>([]);
  const [msgBox, setMsgBox] = useState<"all" | "inbox" | "sent" | "broadcasts">("all");
  const [recipients, setRecipients] = useState<PlatformUser[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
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

  // Ticket Reply & Assign
  const [replyBody, setReplyBody] = useState("");
  const [assignUserId, setAssignUserId] = useState("");

  // Internal Message Composer
  const [composeOpen, setComposeOpen] = useState(false);
  const [msgIsBroadcast, setMsgIsBroadcast] = useState(false);
  const [msgRecipientId, setMsgRecipientId] = useState("");
  const [msgTargetRole, setMsgTargetRole] = useState("");
  const [msgOrgId, setMsgOrgId] = useState("");
  const [msgPriority, setMsgPriority] = useState<"normal" | "high" | "urgent">("normal");
  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");

  // Broadcast Announcement Form (Notifications Management)
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [bcRole, setBcRole] = useState("");
  const [bcCompanyId, setBcCompanyId] = useState("");
  const [bcProvinceId, setBcProvinceId] = useState("");
  const [bcSending, setBcSending] = useState(false);

  const canAssign = hasRole(["holding_admin", "holding_exec", "support_agent", "company_ceo"]);
  const canBroadcast = hasRole(["holding_admin", "holding_exec", "company_ceo", "support_agent"]);

  const loadSupportData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, sRes, nRes, mRes, recRes] = await Promise.all([
        apiFetch<Ticket[]>("/tickets?per_page=30"),
        apiFetch<SlaMetrics>("/tickets/metrics/sla"),
        apiFetch<NotificationItem[]>("/notifications?per_page=30"),
        apiFetch<InternalMessage[]>(`/messages?box=${msgBox}&per_page=30`),
        apiFetch<PlatformUser[]>("/messages/recipients"),
      ]);
      const tList = tRes.data || [];
      setTickets(tList);
      setSla(sRes.data);
      setNotifications(nRes.data || []);
      setMessages(mRes.data || []);
      setRecipients(recRes.data || []);
      if (tList.length > 0 && !selectedTicket) {
        const detail = await apiFetch<Ticket>(`/tickets/${tList[0].id}`);
        setSelectedTicket(detail.data);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری مرکز ارتباطات و پشتیبانی.");
    } finally {
      setLoading(false);
    }
  }, [msgBox, selectedTicket]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadSupportData();
      if (canAssign) {
        apiFetch<PlatformUser[]>("/iam/users?per_page=50")
          .then((res) => setUsersList(res.data || []))
          .catch(() => {});
      }
      Promise.all([apiFetch<Organization[]>("/iam/organizations"), apiFetch<Province[]>("/iam/provinces")])
        .then(([oRes, pRes]) => {
          setOrgs((oRes.data || []).filter((o) => o.type === "subsidiary"));
          setProvinces(pRes.data || []);
        })
        .catch(() => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, canAssign, loadSupportData]);

  async function selectTicket(id: number) {
    try {
      const res = await apiFetch<Ticket>(`/tickets/${id}`);
      setSelectedTicket(res.data);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("hr-notifications-updated"));
      }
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
      await selectTicket(selectedTicket.id);
      await loadSupportData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ارجاع تیکت.");
    }
  }

  async function handleStatusChange(status: string) {
    if (!selectedTicket) return;
    try {
      await apiFetch(`/tickets/${selectedTicket.id}/status`, {
        method: "PATCH",
        body: { status },
      });
      await selectTicket(selectedTicket.id);
      await loadSupportData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تغییر وضعیت تیکت.");
    }
  }

  async function handleMarkNotificationRead(id: number) {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "POST" });
      await loadSupportData();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("hr-notifications-updated"));
      }
    } catch {
      // ignore
    }
  }

  async function handleMarkAllNotificationsRead() {
    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
      await loadSupportData();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("hr-notifications-updated"));
      }
    } catch {
      // ignore
    }
  }

  async function handleSendInternalMessage(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/messages", {
        method: "POST",
        body: {
          is_broadcast: msgIsBroadcast,
          recipient_id: msgIsBroadcast || !msgRecipientId ? null : Number(msgRecipientId),
          target_role: msgIsBroadcast && msgTargetRole ? msgTargetRole : null,
          organization_id: msgIsBroadcast && msgOrgId ? Number(msgOrgId) : null,
          priority: msgPriority,
          subject: msgSubject,
          body: msgBody,
        },
      });
      setComposeOpen(false);
      setMsgSubject("");
      setMsgBody("");
      setFeedback("پیام داخلی ارسال و اعلان آن برای گیرنده/گیرندگان صادر شد.");
      await loadSupportData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ارسال پیام داخلی.");
    }
  }

  async function handleMarkMessageRead(id: number) {
    try {
      await apiFetch(`/messages/${id}/read`, { method: "POST" });
      await loadSupportData();
    } catch {
      // ignore
    }
  }

  async function handleSendBroadcastNotification(e: React.FormEvent) {
    e.preventDefault();
    setBcSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ recipients_count: number }>("/notifications/broadcast", {
        method: "POST",
        body: {
          title: bcTitle,
          body: bcBody,
          target_role: bcRole || null,
          company_id: bcCompanyId ? Number(bcCompanyId) : null,
          province_id: bcProvinceId ? Number(bcProvinceId) : null,
        },
      });
      setBcTitle("");
      setBcBody("");
      setFeedback(`اطلاعیه سیستمی برای ${formatFaNumber(res.data.recipients_count)} کاربر ارسال شد.`);
      await loadSupportData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ارسال اطلاعیه همگانی.");
    } finally {
      setBcSending(false);
    }
  }

  return (
    <AppShell
      title="مرکز پیام‌رسانی، پشتیبانی و مدیریت اعلان‌ها"
      subtitle="تیکتینگ با SLA، صندوق پیام داخلی بین نقش‌ها و کمربسته‌ها، و پنل ارسال اطلاعیه سازمانی"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <Mail className="h-4 w-4" />
            ارسال پیام داخلی
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            ثبت تیکت پشتیبانی
          </button>
        </div>
      }
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {/* Sub-Nav Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-xs shadow-xs">
        {[
          { id: "tickets", label: `تیکتینگ و SLA (${formatFaNumber(tickets.length)})`, icon: Headphones },
          { id: "messages", label: `پیام‌رسانی داخلی (${formatFaNumber(messages.length)})`, icon: Mail },
          { id: "notifications", label: `اعلان‌ها و اطلاعیه‌ها (${formatFaNumber(notifications.length)})`, icon: Bell },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as SupportTab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-bold transition ${
                active
                  ? "bg-gradient-to-l from-emerald-600 to-teal-600 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* SLA Metrics */}
      {sla && tab === "tickets" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="کل تیکت‌ها" value={formatFaNumber(sla.total_tickets)} hint={`${formatFaNumber(sla.open_tickets)} تیکت باز`} icon={<Headphones className="h-5 w-5" />} accent="sky" />
          <StatCard label="نرخ پایبندی به SLA" value={`${formatFaNumber(sla.on_time_rate_pct, 1)}٪`} hint={`${formatFaNumber(sla.overdue_tickets)} مورد تأخیر`} icon={<Clock className="h-5 w-5" />} accent="emerald" />
          <StatCard label="تیکت‌های حل‌شده" value={formatFaNumber(sla.resolved_tickets)} icon={<Check className="h-5 w-5" />} accent="amber" />
          <StatCard label="میانگین زمان حل (ساعت)" value={formatFaNumber(sla.avg_resolution_hours, 1)} icon={<Clock className="h-5 w-5" />} accent="violet" />
        </div>
      )}

      {tab === "tickets" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Card title="فهرست تیکت‌ها">
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                </div>
              ) : tickets.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-secondary)]">تیکتی ثبت نشده است.</p>
              ) : (
                <div className="space-y-2.5">
                  {tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => selectTicket(t.id)}
                      className={`w-full rounded-xl border p-3 text-right text-xs transition ${
                        selectedTicket?.id === t.id
                          ? "border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30"
                          : "border-[var(--border-color)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-sky-700 dark:text-sky-300">{t.ticket_code}</span>
                        <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold">
                          {TICKET_STATUS_LABELS[t.status] || t.status}
                        </span>
                      </div>
                      <div className="mt-1 font-bold text-[var(--text-primary)]">{t.subject}</div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{TICKET_CATEGORY_LABELS[t.category] || t.category}</span>
                        <span>اولویت: {TICKET_PRIORITY_LABELS[t.priority] || t.priority}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {selectedTicket ? (
              <Card
                title={`${selectedTicket.ticket_code} — ${selectedTicket.subject}`}
                subtitle={`مهلت پاسخ SLA: ${formatFaDate(selectedTicket.sla_deadline, true)}`}
              >
                <div className="space-y-4 text-xs">
                  <p className="rounded-xl bg-[var(--bg-canvas)] p-3 leading-6">{selectedTicket.description}</p>

                  {canAssign && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-color)] p-3">
                      <select
                        value={assignUserId}
                        onChange={(e) => setAssignUserId(e.target.value)}
                        className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                      >
                        <option value="">ارجاع به مسئول...</option>
                        {usersList.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.email})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAssignTicket}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        ارجاع
                      </button>
                      <select
                        value={selectedTicket.status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-bold"
                      >
                        {Object.entries(TICKET_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="font-bold">تاریخچه مکاتبات</div>
                    {(selectedTicket.messages || []).map((m) => (
                      <div key={m.id} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <strong>{m.sender?.name || "کاربر"}</strong>
                          <span>{formatFaDate(m.created_at, true)}</span>
                        </div>
                        <p className="mt-1 leading-6">{m.body}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendReply} className="flex gap-2">
                    <input
                      type="text"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="پاسخ یا پیگیری جدید بنویسید..."
                      className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white"
                    >
                      <Send className="h-3.5 w-3.5" />
                      ارسال
                    </button>
                  </form>
                </div>
              </Card>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 2: Internal Messaging */}
      {tab === "messages" && (
        <Card
          title="صندوق پیام‌رسانی داخلی و ابلاغیه‌ها"
          subtitle="ارتباط مستقیم با راهبران و کمربسته‌های روستا، ناظران، مجریان و مدیران شرکت‌ها"
          action={
            <div className="flex flex-wrap gap-1.5 text-xs">
              {([
                ["all", "همه"],
                ["inbox", "دریافتی"],
                ["sent", "ارسالی"],
                ["broadcasts", "ابلاغیه‌های گروهی"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMsgBox(key)}
                  className={`rounded-lg px-3 py-1.5 font-bold ${
                    msgBox === key ? "bg-indigo-600 text-white" : "bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          {messages.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-secondary)]">پیامی در این بخش یافت نشد.</p>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border p-4 text-xs ${
                    !m.read_at && m.recipient_id === user?.id
                      ? "border-indigo-300 bg-indigo-50/50 dark:border-indigo-800 dark:bg-indigo-950/30"
                      : "border-[var(--border-color)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[var(--text-primary)]">{m.subject}</span>
                      {m.is_broadcast && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          ابلاغیه {m.target_role ? `(${ROLE_LABELS[m.target_role] || m.target_role})` : "همگانی"}
                        </span>
                      )}
                      {m.priority !== "normal" && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          {m.priority === "urgent" ? "فوری" : "مهم"}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">{formatFaDate(m.created_at, true)}</span>
                  </div>
                  <p className="mt-2 leading-6 text-[var(--text-primary)]">{m.body}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-color)] pt-2 text-[11px] text-[var(--text-secondary)]">
                    <div>
                      فرستنده: <strong>{m.sender?.name}</strong>
                      {m.recipient?.name && ` ← گیرنده: ${m.recipient.name}`}
                      {m.village?.name && ` • روستا: ${m.village.name}`}
                      {m.project?.code && ` • پروژه: ${m.project.code}`}
                    </div>
                    {!m.read_at && m.recipient_id === user?.id && (
                      <button
                        type="button"
                        onClick={() => handleMarkMessageRead(m.id)}
                        className="font-bold text-indigo-600 hover:underline"
                      >
                        علامت‌گذاری خوانده‌شده
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: Notifications Center & Admin Broadcast Panel */}
      {tab === "notifications" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className={canBroadcast ? "lg:col-span-7" : "lg:col-span-12"}>
            <Card
              title="صندوق اعلان‌های شخصی و هشدارهای سیستم"
              action={
                notifications.some((n) => n.status === "unread") ? (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllNotificationsRead()}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    علامت‌گذاری همه به‌عنوان خوانده‌شده
                  </button>
                ) : undefined
              }
            >
              {notifications.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-secondary)]">اعلانی موجود نیست.</p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-3 text-xs ${
                        n.status === "unread"
                          ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                          : "border-[var(--border-color)] bg-[var(--bg-canvas)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold">
                          <Bell className="h-3.5 w-3.5 text-emerald-600" />
                          {n.title}
                        </div>
                        {n.status === "unread" && (
                          <button
                            type="button"
                            onClick={() => handleMarkNotificationRead(n.id)}
                            className="text-[11px] font-bold text-emerald-700 hover:underline"
                          >
                            خوانده شد
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-[var(--text-secondary)]">{n.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {canBroadcast && (
            <div className="lg:col-span-5">
              <Card
                title="پنل ارسال اعلان و اطلاعیه سازمانی"
                subtitle="ارسال اعلان فوری به یک نقش خاص (مثلاً کمربسته‌ها)، شرکت یا استان"
              >
                <form onSubmit={handleSendBroadcastNotification} className="space-y-3 text-xs">
                  <input
                    required
                    type="text"
                    value={bcTitle}
                    onChange={(e) => setBcTitle(e.target.value)}
                    placeholder="عنوان اطلاعیه..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                  <textarea
                    required
                    rows={3}
                    value={bcBody}
                    onChange={(e) => setBcBody(e.target.value)}
                    placeholder="متن اطلاعیه یا دستورالعمل..."
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                  <select
                    value={bcRole}
                    onChange={(e) => setBcRole(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                  >
                    <option value="">همه نقش‌ها</option>
                    {Object.entries(ROLE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={bcCompanyId}
                      onChange={(e) => setBcCompanyId(e.target.value)}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <option value="">همه شرکت‌ها</option>
                      {orgs.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={bcProvinceId}
                      onChange={(e) => setBcProvinceId(e.target.value)}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <option value="">همه استان‌ها</option>
                      {provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={bcSending}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {bcSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
                    انتشار اعلان برای مخاطبان منتخب
                  </button>
                </form>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Compose Internal Message Modal */}
      <Modal open={composeOpen} onClose={() => setComposeOpen(false)} title="ارسال پیام داخلی یا ابلاغیه گروهی">
        <form onSubmit={handleSendInternalMessage} className="space-y-3 text-xs">
          {canBroadcast && (
            <label className="inline-flex cursor-pointer items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={msgIsBroadcast}
                onChange={(e) => setMsgIsBroadcast(e.target.checked)}
                className="accent-indigo-600"
              />
              ارسال به‌صورت ابلاغیه گروهی (Broadcast)
            </label>
          )}

          {!msgIsBroadcast ? (
            <select
              required
              value={msgRecipientId}
              onChange={(e) => setMsgRecipientId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            >
              <option value="">انتخاب گیرنده...</option>
              {recipients.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.email})
                </option>
              ))}
            </select>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <select
                value={msgTargetRole}
                onChange={(e) => setMsgTargetRole(e.target.value)}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">همه نقش‌ها</option>
                {Object.entries(ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={msgOrgId}
                onChange={(e) => setMsgOrgId(e.target.value)}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">همه شرکت‌ها</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <input
              required
              type="text"
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="موضوع پیام"
              className="col-span-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
            <select
              value={msgPriority}
              onChange={(e) => setMsgPriority(e.target.value as "normal" | "high" | "urgent")}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            >
              <option value="normal">عادی</option>
              <option value="high">مهم</option>
              <option value="urgent">فوری</option>
            </select>
          </div>
          <textarea
            required
            rows={4}
            value={msgBody}
            onChange={(e) => setMsgBody(e.target.value)}
            placeholder="متن پیام..."
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white hover:bg-indigo-700">
            ارسال پیام
          </button>
        </form>
      </Modal>

      {/* Create Ticket Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="ثبت تیکت پشتیبانی جدید">
        <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">دسته‌بندی</label>
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as "technical" | "financial" | "governance" | "field" | "complaint")
                }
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
              <label className="mb-1 block font-semibold">اولویت (SLA)</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as "urgent" | "normal" | "suggestion")}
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
          <input
            required
            type="text"
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            placeholder="موضوع تیکت..."
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <textarea
            required
            rows={4}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="شرح کامل مشکل یا درخواست..."
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700"
          >
            {creating ? "در حال ثبت..." : "ثبت تیکت"}
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
