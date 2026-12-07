"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, CheckCircle2, GitMerge, Key, Loader2, Plus, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABELS, SECTOR_LABELS, formatFaDate, formatFaNumber } from "@/lib/persian";
import { AuditLog, Organization, Province, Role, SyncConflict, User as PlatformUser } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

type AdminTab = "orgs" | "users" | "roles" | "audit" | "sync";

export default function AdminPage() {
  const { user, hasRole } = useAuth();
  const [tab, setTab] = useState<AdminTab>("orgs");
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [chainIntegrity, setChainIntegrity] = useState<{
    valid: boolean;
    checked_records?: number;
    checked_rows?: number;
  } | null>(null);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create User Modal
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", username: "", email: "", password: "", mfa_enabled: false });

  // Assign Role Modal
  const [assignTarget, setAssignTarget] = useState<PlatformUser | null>(null);
  const [assignRole, setAssignRole] = useState("company_pm");
  const [assignCompanyId, setAssignCompanyId] = useState("");
  const [assignProvinceId, setAssignProvinceId] = useState("");
  const [assignReason, setAssignReason] = useState("");

  const canManageUsers = hasRole(["holding_admin", "holding_exec", "company_ceo"]);
  const canViewRoles = hasRole(["holding_admin", "holding_exec", "company_ceo"]);
  const canViewAudit = hasRole(["holding_admin", "holding_exec"]);
  const canResolveSync = hasRole(["supervisor", "company_ceo", "holding_exec", "holding_admin"]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgRes, provRes, syncRes] = await Promise.all([
        apiFetch<Organization[]>("/iam/organizations"),
        apiFetch<Province[]>("/iam/provinces"),
        apiFetch<SyncConflict[]>("/sync/conflicts"),
      ]);
      setOrgs(orgRes.data || []);
      setProvinces(provRes.data || []);
      setConflicts(syncRes.data || []);

      if (canManageUsers) {
        const uRes = await apiFetch<PlatformUser[]>("/iam/users?per_page=50");
        setUsers(uRes.data || []);
      }
      if (canViewRoles) {
        const rRes = await apiFetch<Role[]>("/iam/roles");
        setRoles(rRes.data || []);
      }
      if (canViewAudit) {
        const aRes = await apiFetch<AuditLog[]>("/iam/audit-logs?per_page=40");
        setAuditLogs(aRes.data || []);
        setChainIntegrity(aRes.meta?.chain_integrity || null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری داده‌های حاکمیتی.");
    } finally {
      setLoading(false);
    }
  }, [canManageUsers, canViewRoles, canViewAudit]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadAll]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/iam/users", { method: "POST", body: newUser });
      setCreateUserOpen(false);
      setNewUser({ name: "", username: "", email: "", password: "", mfa_enabled: false });
      setFeedback("کاربر جدید ایجاد شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ایجاد کاربر.");
    }
  }

  async function handleSaveAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget) return;
    setError(null);
    try {
      await apiFetch(`/iam/users/${assignTarget.id}/assignments`, {
        method: "PUT",
        body: {
          assignments: [
            {
              role: assignRole,
              company_id: assignCompanyId ? Number(assignCompanyId) : null,
              province_id: assignProvinceId ? Number(assignProvinceId) : null,
              delegation_reason: assignReason || null,
            },
          ],
        },
      });
      setAssignTarget(null);
      setFeedback("انتساب نقش و محدوده دسترسی ABAC کاربر به‌روزرسانی شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در انتساب نقش.");
    }
  }

  async function handleResolveConflict(id: number, resolution: "accepted_client" | "kept_server" | "merged") {
    setError(null);
    try {
      await apiFetch(`/sync/conflicts/${id}/resolve`, {
        method: "POST",
        body: { resolution, resolution_notes: "حل تعارض از طریق پنل مدیریتی" },
      });
      setFeedback("تعارض همگام‌سازی با موفقیت تعیین تکلیف شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در حل تعارض همگام‌سازی.");
    }
  }

  return (
    <AppShell
      title="مرکز حاکمیت، سازمان‌ها، IAM، ممیزی و همگام‌سازی"
      subtitle="مدیریت ساختار هلدینگ و ۴ شرکت تابعه، دسترسی‌های RBAC+ABAC، زنجیره ممیزی و تعارض‌های آفلاین"
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      <div className="flex flex-wrap gap-2">
        {[
          { id: "orgs", label: "سازمان‌ها و استان‌ها", icon: Building2, show: true },
          { id: "users", label: "کاربران و تفویض اختیار", icon: Users, show: canManageUsers },
          { id: "roles", label: "نقش‌ها و مجوزها", icon: Key, show: canViewRoles },
          { id: "audit", label: "گزارش ممیزی تغییرناپذیر", icon: ShieldCheck, show: canViewAudit },
          { id: "sync", label: `تعارض‌های همگام‌سازی (${formatFaNumber(conflicts.length)})`, icon: GitMerge, show: true },
        ]
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as AdminTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  tab === t.id
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <>
          {tab === "orgs" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="ساختار هلدینگ و شرکت‌های تابعه">
                <div className="space-y-3 text-xs">
                  {orgs.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold">{o.name}</span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          {o.type === "holding" ? "هلدینگ مادر" : SECTOR_LABELS[o.sector] || o.sector}
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--text-secondary)]">{o.description}</p>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="استان‌ها و شهرستان‌های تحت پوشش">
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  {provinces.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div className="font-bold">
                        {p.name} ({p.code})
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        شهرستان‌ها: {(p.counties || []).map((c) => c.name).join("، ") || "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {tab === "users" && canManageUsers && (
            <Card
              title="مدیریت کاربران، انتساب محدوده ABAC و تفویض اختیار"
              action={
                hasRole(["holding_admin", "company_ceo"]) && (
                  <button
                    type="button"
                    onClick={() => setCreateUserOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> ایجاد کاربر
                  </button>
                )
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-2.5 px-3">نام</th>
                      <th className="py-2.5 px-3">ایمیل / نام کاربری</th>
                      <th className="py-2.5 px-3">MFA</th>
                      <th className="py-2.5 px-3">انتساب‌های فعال (نقش و محدوده)</th>
                      <th className="py-2.5 px-3">اقدام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 px-3 font-bold">{u.name}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{u.email}</td>
                        <td className="py-2.5 px-3">{u.mfa_enabled ? "فعال" : "غیرفعال"}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {(u.role_assignments || []).map((ra) => {
                              const roleObj = typeof ra.role === "object" ? ra.role : null;
                              const roleName = roleObj ? roleObj.display_name || roleObj.name : String(ra.role || "");
                              const scopeText = ra.company?.name || ra.province?.name || "هلدینگ";
                              return (
                                <span
                                  key={ra.id}
                                  className="rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px]"
                                >
                                  {roleName} ({scopeText})
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {hasRole(["holding_admin", "company_ceo"]) && (
                            <button
                              type="button"
                              onClick={() => setAssignTarget(u)}
                              className="rounded-lg bg-sky-600 px-2.5 py-1 font-bold text-white"
                            >
                              انتساب / تفویض
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === "roles" && canViewRoles && (
            <Card title="ماتریس نقش‌ها و مجوزهای تفکیکی (RBAC)">
              <div className="grid gap-4 md:grid-cols-2">
                {roles.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">{r.display_name}</span>
                      <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">{r.name}</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {(r.permissions || []).map((perm) => (
                        <span
                          key={perm.id}
                          className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px]"
                          title={perm.description || ""}
                        >
                          {perm.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {tab === "audit" && canViewAudit && (
            <Card
              title="گزارش ممیزی تغییرناپذیر با زنجیره درهم‌سازی (Hash-Chained Audit Log)"
              action={
                chainIntegrity && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                      chainIntegrity.valid
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {chainIntegrity.valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                    {chainIntegrity.valid
                      ? `زنجیره رمزنگاری معتبر (${formatFaNumber(chainIntegrity.checked_records ?? chainIntegrity.checked_rows)} ردیف)`
                      : "عدم تطابق زنجیره هش!"}
                  </span>
                )
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">رویداد</th>
                      <th className="py-2 px-3">کاربر</th>
                      <th className="py-2 px-3">موجودیت</th>
                      <th className="py-2 px-3">کد وضعیت</th>
                      <th className="py-2 px-3">IP</th>
                      <th className="py-2 px-3">هش ردیف</th>
                      <th className="py-2 px-3">زمان</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 px-3 font-mono">{log.id}</td>
                        <td className="py-2 px-3 font-mono font-bold text-sky-700 dark:text-sky-300">{log.action}</td>
                        <td className="py-2 px-3">{log.user?.name || "ناشناس"}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ""}
                        </td>
                        <td className="py-2 px-3 font-mono">{log.status_code}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{log.ip_address}</td>
                        <td className="py-2 px-3 font-mono text-[10px]" title={log.row_hash || ""}>
                          {log.row_hash ? `${log.row_hash.slice(0, 12)}...` : "—"}
                        </td>
                        <td className="py-2 px-3">{formatFaDate(log.created_at, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === "sync" && (
            <Card
              title="مدیریت تعارض‌های همگام‌سازی آفلاین موبایل (Sync Conflicts)"
              subtitle="بدون بازنویسی خاموش داده‌ها؛ مقایسه داده کلاینت با نسخه سرور"
            >
              {conflicts.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                  هیچ تعارض همگام‌سازی در محدوده شما ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-4">
                  {conflicts.map((c) => (
                    <div
                      key={c.id}
                      className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          تعارض #{formatFaNumber(c.id)} • {c.entity_type} #{formatFaNumber(c.entity_id)}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
                          نسخه کلاینت: {c.expected_version} / سرور: {c.actual_version} • وضعیت: {c.status}
                        </span>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <pre className="overflow-x-auto rounded-xl bg-[var(--bg-surface)] p-3 font-mono text-[11px]" dir="ltr">
                          {JSON.stringify(c.client_payload, null, 2)}
                        </pre>
                        <pre className="overflow-x-auto rounded-xl bg-[var(--bg-surface)] p-3 font-mono text-[11px]" dir="ltr">
                          {JSON.stringify(c.server_snapshot, null, 2)}
                        </pre>
                      </div>
                      {c.status === "pending" && canResolveSync && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleResolveConflict(c.id, "accepted_client")}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                          >
                            پذیرش داده میدانی
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveConflict(c.id, "kept_server")}
                            className="rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white"
                          >
                            حفظ نسخه سرور
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveConflict(c.id, "merged")}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white"
                          >
                            ادغام (Merge)
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* Create User Modal */}
      <Modal open={createUserOpen} onClose={() => setCreateUserOpen(false)} title="ایجاد کاربر جدید">
        <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
          <input
            required
            type="text"
            placeholder="نام و نام خانوادگی"
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <input
            required
            type="text"
            placeholder="نام کاربری (انگلیسی)"
            value={newUser.username}
            onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <input
            required
            type="email"
            placeholder="ایمیل"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <input
            required
            type="password"
            minLength={8}
            placeholder="رمز عبور (حداقل ۸ کاراکتر)"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={newUser.mfa_enabled}
              onChange={(e) => setNewUser({ ...newUser, mfa_enabled: e.target.checked })}
            />
            الزام احراز هویت دومرحله‌ای (MFA)
          </label>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white"
          >
            ایجاد کاربر
          </button>
        </form>
      </Modal>

      {/* Assign Role Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={`انتساب نقش و محدوده دسترسی: ${assignTarget?.name || ""}`}
      >
        <form onSubmit={handleSaveAssignment} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">نقش سازمانی</label>
            <select
              value={assignRole}
              onChange={(e) => setAssignRole(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            >
              {Object.entries(ROLE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">محدوده شرکت (اختیاری)</label>
              <select
                value={assignCompanyId}
                onChange={(e) => setAssignCompanyId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">بدون محدودیت شرکت</option>
                {orgs
                  .filter((o) => o.type === "subsidiary")
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">محدوده استان (اختیاری)</label>
              <select
                value={assignProvinceId}
                onChange={(e) => setAssignProvinceId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">بدون محدودیت استان</option>
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">دلیل انتساب یا تفویض اختیار</label>
            <input
              type="text"
              value={assignReason}
              onChange={(e) => setAssignReason(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white"
          >
            ثبت انتساب جدید
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
