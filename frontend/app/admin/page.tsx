"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  GitMerge,
  Key,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABELS, SECTOR_LABELS, formatFaDate, formatFaNumber } from "@/lib/persian";
import {
  ActiveSession,
  AuditLog,
  Organization,
  Permission,
  Project,
  Province,
  Role,
  SecuritySummary,
  SyncConflict,
  User as PlatformUser,
  Village,
} from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

type AdminTab = "orgs" | "users" | "roles" | "security" | "sync";

const AVAILABLE_PERMISSIONS: Array<{ name: string; module: string; label: string }> = [
  { name: "iam.manage", module: "حاکمیت و کاربران", label: "مدیریت کاربران، نقش‌ها و نشست‌ها" },
  { name: "audit.view", module: "حاکمیت و کاربران", label: "مشاهده گزارش ممیزی تغییرناپذیر" },
  { name: "villages.view", module: "روستاها", label: "مشاهده شناسنامه روستاها" },
  { name: "villages.manage", module: "روستاها", label: "ثبت و ویرایش شناسنامه روستا" },
  { name: "villages.score", module: "روستاها", label: "تنظیم معیارهای امتیازدهی" },
  { name: "projects.view", module: "عملیات و پروژه‌ها", label: "مشاهده پرونده پروژه‌ها" },
  { name: "projects.create", module: "عملیات و پروژه‌ها", label: "ثبت پیشنهاد و ایجاد طرح" },
  { name: "projects.approve", module: "عملیات و پروژه‌ها", label: "تصویب / رد مراحل طرح" },
  { name: "projects.view_financials", module: "عملیات و پروژه‌ها", label: "مشاهده بودجه و اطلاعات مالی" },
  { name: "projects.view_confidential", module: "عملیات و پروژه‌ها", label: "مشاهده پرونده‌های محرمانه" },
  { name: "reports.submit", module: "گزارش میدانی و نظارت", label: "ثبت گزارش پیشرفت و میدانی" },
  { name: "reports.inspect", module: "گزارش میدانی و نظارت", label: "بازرسی، تایید و ثبت مغایرت" },
  { name: "effectiveness.evaluate", module: "اثربخشی", label: "ثبت خط مبنا و ارزیابی خوداتکایی" },
  { name: "support.manage", module: "پشتیبانی و ارتباطات", label: "مدیریت تیکت‌ها، SLA و اطلاعیه‌ها" },
];

export default function AdminPage() {
  const { user, hasRole } = useAuth();
  const [tab, setTab] = useState<AdminTab>("orgs");
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [securitySummary, setSecuritySummary] = useState<SecuritySummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState("");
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

  // Assign Role / Village Lead (کمربسته) Modal
  const [assignTarget, setAssignTarget] = useState<PlatformUser | null>(null);
  const [assignRole, setAssignRole] = useState("village_lead");
  const [assignCompanyId, setAssignCompanyId] = useState("");
  const [assignProvinceId, setAssignProvinceId] = useState("");
  const [assignVillageId, setAssignVillageId] = useState("");
  const [assignProjectId, setAssignProjectId] = useState("");
  const [assignValidFrom, setAssignValidFrom] = useState("");
  const [assignValidUntil, setAssignValidUntil] = useState("");
  const [assignReason, setAssignReason] = useState("");

  // Role Permission Editor
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [savingRole, setSavingRole] = useState(false);
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDisplay, setNewRoleDisplay] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");

  const canManageUsers = hasRole(["holding_admin", "holding_exec", "company_ceo"]);
  const canViewRoles = hasRole(["holding_admin", "holding_exec", "company_ceo"]);
  const canEditRoles = hasRole("holding_admin");
  const canViewSecurity = hasRole(["holding_admin", "holding_exec", "company_ceo"]);
  const canViewAudit = hasRole(["holding_admin", "holding_exec"]);
  const canResolveSync = hasRole(["supervisor", "company_ceo", "holding_exec", "holding_admin"]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgRes, provRes, syncRes, vilRes, prjRes] = await Promise.all([
        apiFetch<Organization[]>("/iam/organizations"),
        apiFetch<Province[]>("/iam/provinces"),
        apiFetch<SyncConflict[]>("/sync/conflicts"),
        apiFetch<Village[]>("/villages?per_page=100"),
        apiFetch<Project[]>("/projects?per_page=100"),
      ]);
      setOrgs(orgRes.data || []);
      setProvinces(provRes.data || []);
      setConflicts(syncRes.data || []);
      setVillages(vilRes.data || []);
      setProjects(prjRes.data || []);

      if (canManageUsers) {
        const uRes = await apiFetch<PlatformUser[]>("/iam/users?per_page=50");
        setUsers(uRes.data || []);
      }
      if (canViewRoles) {
        const rRes = await apiFetch<Role[]>("/iam/roles");
        const rList = rRes.data || [];
        setRoles(rList);
        if (rList.length > 0) {
          setEditingRole((prev) => {
            if (prev) {
              const refreshed = rList.find((r) => r.id === prev.id) || prev;
              setSelectedPerms((refreshed.permissions || []).map((p: Permission) => p.name));
              return refreshed;
            }
            setSelectedPerms((rList[0].permissions || []).map((p: Permission) => p.name));
            return rList[0];
          });
        }
      }
      if (canViewSecurity) {
        const [sessRes, secRes] = await Promise.all([
          apiFetch<ActiveSession[]>("/iam/sessions"),
          apiFetch<SecuritySummary>("/iam/security-summary"),
        ]);
        setSessions(sessRes.data || []);
        setSecuritySummary(secRes.data);
      }
      if (canViewAudit) {
        const aRes = await apiFetch<AuditLog[]>("/iam/audit-logs?per_page=40");
        setAuditLogs(aRes.data || []);
        if (aRes.meta?.chain_integrity) {
          setChainIntegrity(aRes.meta.chain_integrity);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در بارگذاری بخش حاکمیت و امنیت.");
    } finally {
      setLoading(false);
    }
  }, [canManageUsers, canViewRoles, canViewSecurity, canViewAudit]);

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
      await apiFetch("/iam/users", {
        method: "POST",
        body: newUser,
      });
      setCreateUserOpen(false);
      setNewUser({ name: "", username: "", email: "", password: "", mfa_enabled: false });
      setFeedback("کاربر جدید ایجاد شد؛ اکنون می‌توانید نقش، روستا یا پروژه را به او منتسب کنید.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ایجاد کاربر.");
    }
  }

  async function handleToggleUserStatus(target: PlatformUser) {
    setError(null);
    try {
      const nextActive = !(target.is_active ?? true);
      await apiFetch(`/iam/users/${target.id}/status`, {
        method: "PATCH",
        body: { is_active: nextActive },
      });
      setFeedback(
        nextActive
          ? `حساب ${target.name} فعال شد.`
          : `حساب ${target.name} غیرفعال و تمام نشست‌های فعال او فوراً باطل شد.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در تغییر وضعیت کاربر.");
    }
  }

  async function handleAssignRole(e: React.FormEvent) {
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
              village_id: assignVillageId ? Number(assignVillageId) : null,
              project_id: assignProjectId ? Number(assignProjectId) : null,
              valid_from: assignValidFrom || null,
              valid_until: assignValidUntil || null,
              delegation_reason: assignReason || null,
            },
          ],
        },
      });
      setAssignTarget(null);
      setFeedback("انتساب نقش و محدوده دسترسی با موفقیت در زنجیره ممیزی ثبت شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در انتساب نقش.");
    }
  }

  async function handleSaveRolePermissions() {
    if (!editingRole) return;
    setSavingRole(true);
    setError(null);
    try {
      await apiFetch(`/iam/roles/${editingRole.id}`, {
        method: "PUT",
        body: { permissions: selectedPerms },
      });
      setFeedback(`مجوزهای نقش «${editingRole.display_name}» به‌روزرسانی شد.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ذخیره مجوزهای نقش.");
    } finally {
      setSavingRole(false);
    }
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/iam/roles", {
        method: "POST",
        body: {
          name: newRoleName,
          display_name: newRoleDisplay,
          description: newRoleDesc,
          permissions: ["villages.view", "projects.view"],
        },
      });
      setNewRoleOpen(false);
      setNewRoleName("");
      setNewRoleDisplay("");
      setNewRoleDesc("");
      setFeedback("نقش جدید ایجاد شد؛ از ماتریس مجوزها سطح دسترسی آن را تنظیم کنید.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ایجاد نقش.");
    }
  }

  async function handleRevokeSession(sessionId: number) {
    setError(null);
    try {
      await apiFetch(`/iam/sessions/${sessionId}`, { method: "DELETE" });
      setFeedback(`نشست #${formatFaNumber(sessionId)} با موفقیت ابطال و در Audit Log ثبت شد.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ابطال نشست.");
    }
  }

  async function handleResolveConflict(id: number, decision: "accepted_client" | "kept_server") {
    setError(null);
    try {
      await apiFetch(`/sync/conflicts/${id}/resolve`, {
        method: "POST",
        body: { decision },
      });
      setFeedback("تعارض همگام‌سازی موبایل با موفقیت تعیین تکلیف شد.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در حل تعارض همگام‌سازی.");
    }
  }

  const permissionsByModule = useMemo(() => {
    const groups: Record<string, typeof AVAILABLE_PERMISSIONS> = {};
    AVAILABLE_PERMISSIONS.forEach((p) => {
      groups[p.module] ??= [];
      groups[p.module].push(p);
    });
    return groups;
  }, []);

  const filteredAuditLogs = useMemo(() => {
    if (!auditActionFilter.trim()) return auditLogs;
    const q = auditActionFilter.trim().toLowerCase();
    return auditLogs.filter((l) => l.action.toLowerCase().includes(q) || (l.user?.name || "").toLowerCase().includes(q));
  }, [auditLogs, auditActionFilter]);

  return (
    <AppShell
      title="مرکز حاکمیت، کنترل دسترسی، امنیت و نشست‌ها"
      subtitle="مدیریت ساختار سازمانی، کمربسته‌ها و تفویض اختیار، ماتریس مجوزها، نشست‌های فعال و زنجیره ممیزی"
    >
      {error && <AlertBox variant="error">{error}</AlertBox>}
      {feedback && <AlertBox variant="success">{feedback}</AlertBox>}

      {/* Sleek Segmented Sub-Nav */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-xs shadow-xs">
        {[
          { id: "orgs", label: "ساختار سازمانی و استان‌ها", icon: Building2, visible: true },
          { id: "users", label: "کاربران، کمربسته‌ها و تفویض اختیار", icon: Users, visible: canManageUsers },
          { id: "roles", label: "ماتریس نقش‌ها و مجوزهای جزئی", icon: Key, visible: canViewRoles },
          { id: "security", label: "منوی امنیتی، نشست‌های فعال و ممیزی", icon: Lock, visible: canViewSecurity },
          { id: "sync", label: `تعارض‌های موبایل (${formatFaNumber(conflicts.length)})`, icon: GitMerge, visible: true },
        ]
          .filter((t) => t.visible)
          .map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as AdminTab)}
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

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <>
          {/* TAB 1: Organizations & Provinces */}
          {tab === "orgs" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="ساختار هلدینگ و شرکت‌های تابعه تخصصی">
                <div className="space-y-3">
                  {orgs.map((org) => (
                    <div
                      key={org.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5 text-xs"
                    >
                      <div>
                        <div className="font-extrabold">{org.name}</div>
                        <div className="mt-0.5 text-[var(--text-secondary)]">{org.description}</div>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {SECTOR_LABELS[org.sector] || org.sector}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="استان‌ها و شهرستان‌های عملیاتی">
                <div className="grid gap-3 sm:grid-cols-2">
                  {provinces.map((prov) => (
                    <div
                      key={prov.id}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs"
                    >
                      <div className="font-bold text-sky-700 dark:text-sky-300">
                        {prov.name} ({prov.code})
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        شهرستان‌ها: {(prov.counties || []).map((c) => c.name).join("، ") || "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {/* TAB 2: Users, Village Leads (کمربسته), Delegations & Offboarding */}
          {tab === "users" && canManageUsers && (
            <Card
              title="مدیریت کاربران، راهبران و کمربسته‌های روستا، و تفویض اختیار"
              subtitle="انتساب دقیق محدوده ABAC (شرکت، استان، روستای مشخص، پروژه مشخص و بازه زمانی تفویض)"
              action={
                <button
                  type="button"
                  onClick={() => setCreateUserOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  ایجاد کاربر جدید
                </button>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-2.5 px-3">نام و مشخصات</th>
                      <th className="py-2.5 px-3">ایمیل / نام کاربری</th>
                      <th className="py-2.5 px-3">وضعیت حساب & MFA</th>
                      <th className="py-2.5 px-3">نقش و محدوده ABAC (روستا / پروژه / استان)</th>
                      <th className="py-2.5 px-3">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {users.map((u) => {
                      const active = u.is_active ?? true;
                      return (
                        <tr key={u.id} className={!active ? "opacity-60" : ""}>
                          <td className="py-3 px-3 font-bold">{u.name}</td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <div>{u.email}</div>
                            <div className="text-[var(--text-secondary)]">{u.username}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  active ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {active ? "فعال" : "غیرفعال"}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  u.mfa_enabled ? "bg-sky-100 text-sky-800" : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                {u.mfa_enabled ? "MFA فعال" : "بدون MFA"}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(u.role_assignments || [])
                                .filter((ra) => ra.is_active)
                                .map((ra) => {
                                  const roleName = typeof ra.role === "string" ? ra.role : ra.role?.name || "";
                                  return (
                                    <span
                                      key={ra.id}
                                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px]"
                                    >
                                      <strong className="text-emerald-700 dark:text-emerald-400">
                                        {ROLE_LABELS[roleName] || roleName}
                                      </strong>
                                      {ra.company?.name && ` • ${ra.company.name}`}
                                      {ra.province?.name && ` • استان ${ra.province.name}`}
                                      {ra.village?.name && ` • روستای ${ra.village.name}`}
                                      {ra.project?.code && ` • پروژه ${ra.project.code}`}
                                    </span>
                                  );
                                })}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignTarget(u);
                                  const firstActive = (u.role_assignments || []).find((ra) => ra.is_active);
                                  const currentRole = firstActive
                                    ? typeof firstActive.role === "string"
                                      ? firstActive.role
                                      : firstActive.role?.name || "village_lead"
                                    : "village_lead";
                                  setAssignRole(currentRole);
                                  setAssignCompanyId(firstActive?.company_id ? String(firstActive.company_id) : "");
                                  setAssignProvinceId(firstActive?.province_id ? String(firstActive.province_id) : "");
                                  setAssignVillageId(firstActive?.village_id ? String(firstActive.village_id) : "");
                                  setAssignProjectId(firstActive?.project_id ? String(firstActive.project_id) : "");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1 text-[11px] font-bold hover:bg-[var(--bg-subtle)]"
                              >
                                <UserCheck className="h-3.5 w-3.5 text-sky-600" />
                                انتساب / تفویض
                              </button>
                              {u.id !== user?.id && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(u)}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                                    active
                                      ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                                      : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                  }`}
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  {active ? "غیرفعال‌سازی" : "فعال‌سازی"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* TAB 3: Granular Role & Permission Matrix Editor */}
          {tab === "roles" && canViewRoles && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <Card
                  title="فهرست نقش‌های سامانه"
                  action={
                    canEditRoles && (
                      <button
                        type="button"
                        onClick={() => setNewRoleOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> نقش جدید
                      </button>
                    )
                  }
                >
                  <div className="space-y-2">
                    {roles.map((r) => {
                      const selected = editingRole?.id === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setEditingRole(r);
                            setSelectedPerms((r.permissions || []).map((p) => p.name));
                          }}
                          className={`w-full rounded-xl border p-3 text-right text-xs transition ${
                            selected
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                              : "border-[var(--border-color)] bg-[var(--bg-canvas)] hover:border-sky-400"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold">{r.display_name}</span>
                            <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold">
                              {formatFaNumber(r.permissions?.length || 0)} مجوز
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[var(--text-secondary)]">{r.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              </div>

              <div className="lg:col-span-8">
                {editingRole ? (
                  <Card
                    title={`ویرایشگر دسترسی جزئی نقش: ${editingRole.display_name}`}
                    subtitle={`شناسه فنی نقش: ${editingRole.name}`}
                    action={
                      canEditRoles && (
                        <button
                          type="button"
                          onClick={handleSaveRolePermissions}
                          disabled={savingRole}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {savingRole ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                          ذخیره ماتریس دسترسی
                        </button>
                      )
                    }
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      {Object.entries(permissionsByModule).map(([moduleName, perms]) => (
                        <div
                          key={moduleName}
                          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5 text-xs"
                        >
                          <div className="mb-2.5 font-extrabold text-sky-700 dark:text-sky-300">{moduleName}</div>
                          <div className="space-y-2">
                            {perms.map((p) => {
                              const checked = selectedPerms.includes(p.name);
                              return (
                                <label key={p.name} className="flex cursor-pointer items-start gap-2">
                                  <input
                                    type="checkbox"
                                    disabled={!canEditRoles}
                                    checked={checked}
                                    onChange={(e) => {
                                      setSelectedPerms((prev) =>
                                        e.target.checked
                                          ? Array.from(new Set([...prev, p.name]))
                                          : prev.filter((item) => item !== p.name)
                                      );
                                    }}
                                    className="mt-0.5 accent-emerald-600"
                                  />
                                  <div>
                                    <div className="font-semibold text-[var(--text-primary)]">{p.label}</div>
                                    <div className="font-mono text-[10px] text-[var(--text-secondary)]">{p.name}</div>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                ) : null}
              </div>
            </div>
          )}

          {/* TAB 4: Security Console, Active Sessions & Hash-Chained Audit Log */}
          {tab === "security" && canViewSecurity && (
            <div className="space-y-6">
              {securitySummary && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="نشست‌های فعال (Tokens)"
                    value={formatFaNumber(securitySummary.active_sessions_count)}
                    hint={`${formatFaNumber(securitySummary.active_users_count)} کاربر فعال از ${formatFaNumber(securitySummary.total_users_count)}`}
                    icon={<Activity className="h-5 w-5" />}
                    accent="sky"
                  />
                  <StatCard
                    label="پوشش احراز دومرحله‌ای (MFA)"
                    value={`${formatFaNumber(securitySummary.mfa_coverage_pct, 1)}٪`}
                    hint={`${formatFaNumber(securitySummary.mfa_enabled_users)} حساب حساس دارای MFA`}
                    icon={<ShieldCheck className="h-5 w-5" />}
                    accent="emerald"
                  />
                  <StatCard
                    label="ورود ناموفق (۲۴ ساعت)"
                    value={formatFaNumber(securitySummary.failed_logins_24h)}
                    hint="تحت پایش Brute-Force"
                    icon={<ShieldAlert className="h-5 w-5" />}
                    accent="amber"
                  />
                  <StatCard
                    label="ممانعت دسترسی BOLA/ABAC (۷ روز)"
                    value={formatFaNumber(securitySummary.scope_denied_7d)}
                    hint={securitySummary.chain_integrity.valid ? "زنجیره Audit سالم" : "هشدار زنجیره!"}
                    icon={<Lock className="h-5 w-5" />}
                    accent="violet"
                  />
                </div>
              )}

              {/* Active Sessions Management */}
              <Card
                title="مدیریت نشست‌های فعال کاربران (Active Sessions)"
                subtitle="ابطال آنی توکن نشست مشکوک یا کاربر جداشده با ثبت رویداد امنیتی"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="py-2 px-3">شناسه</th>
                        <th className="py-2 px-3">کاربر</th>
                        <th className="py-2 px-3">نقش‌ها</th>
                        <th className="py-2 px-3">دستگاه / نام توکن</th>
                        <th className="py-2 px-3">آخرین فعالیت</th>
                        <th className="py-2 px-3">ایجاد</th>
                        <th className="py-2 px-3">اقدام امنیتی</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]">
                      {sessions.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 px-3 font-mono">#{s.id}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold">{s.user_name}</div>
                            <div className="font-mono text-[10px] text-[var(--text-secondary)]">{s.user_email}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            {s.roles.map((r) => ROLE_LABELS[r] || r).join("، ") || "—"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {s.token_name}
                            {s.is_current && (
                              <span className="mr-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                نشست فعلی شما
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">{formatFaDate(s.last_used_at, true)}</td>
                          <td className="py-2.5 px-3">{formatFaDate(s.created_at, true)}</td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              ابطال نشست
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Hash-Chained Audit Log */}
              {canViewAudit && (
                <Card
                  title="گزارش ممیزی تغییرناپذیر با زنجیره درهم‌سازی (Hash-Chained Audit Log)"
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={auditActionFilter}
                        onChange={(e) => setAuditActionFilter(e.target.value)}
                        placeholder="فیلتر رویداد یا کاربر..."
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none"
                      />
                      {chainIntegrity && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                            chainIntegrity.valid ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {chainIntegrity.valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                          {chainIntegrity.valid
                            ? `زنجیره رمزنگاری معتبر (${formatFaNumber(chainIntegrity.checked_records ?? chainIntegrity.checked_rows)} ردیف)`
                            : "عدم تطابق زنجیره هش!"}
                        </span>
                      )}
                    </div>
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
                        {filteredAuditLogs.map((log) => (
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
            </div>
          )}

          {/* TAB 5: Sync Conflicts */}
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
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
            placeholder="نام و نام خانوادگی"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <input
            required
            type="text"
            value={newUser.username}
            onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            placeholder="نام کاربری (انگلیسی)"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <input
            required
            type="email"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            placeholder="ایمیل سازمانی"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <input
            required
            minLength={8}
            type="password"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            placeholder="رمز عبور قوی (حداقل ۸ کاراکتر)"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <label className="inline-flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={newUser.mfa_enabled}
              onChange={(e) => setNewUser({ ...newUser, mfa_enabled: e.target.checked })}
            />
            الزام احراز هویت دومرحله‌ای (MFA)
          </label>
          <button type="submit" className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white">
            ایجاد کاربر
          </button>
        </form>
      </Modal>

      {/* Assign Role + Village Lead (کمربسته) + Delegation Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={assignTarget ? `انتساب نقش، محدوده ABAC و تفویض اختیار: ${assignTarget.name}` : ""}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleAssignRole} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">نقش سازمانی</label>
            <select
              value={assignRole}
              onChange={(e) => setAssignRole(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.name}>
                  {ROLE_LABELS[r.name] || r.display_name} ({r.name})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">شرکت تابعه (اختیاری)</label>
              <select
                value={assignCompanyId}
                onChange={(e) => setAssignCompanyId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">همه / سطح هلدینگ</option>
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
              <label className="mb-1 block font-semibold">استان محدوده (اختیاری)</label>
              <select
                value={assignProvinceId}
                onChange={(e) => setAssignProvinceId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">کل کشور</option>
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">روستای هدف (مخصوص کمربسته / راهبر روستا)</label>
              <select
                value={assignVillageId}
                onChange={(e) => setAssignVillageId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">همه روستاهای محدوده</option>
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.province?.name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">پروژه مشخص (اختیاری برای مجری/ناظر)</label>
              <select
                value={assignProjectId}
                onChange={(e) => setAssignProjectId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">همه پروژه‌های محدوده</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">شروع اعتبار تفویض (اختیاری)</label>
              <input
                type="date"
                value={assignValidFrom}
                onChange={(e) => setAssignValidFrom(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">پایان اعتبار تفویض (اختیاری)</label>
              <input
                type="date"
                value={assignValidUntil}
                onChange={(e) => setAssignValidUntil(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              />
            </div>
          </div>

          <input
            type="text"
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
            placeholder="دلیل انتساب یا حکم تفویض اختیار..."
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button type="submit" className="w-full rounded-xl bg-sky-600 px-4 py-2.5 font-bold text-white hover:bg-sky-700">
            ثبت انتساب و محدوده دسترسی
          </button>
        </form>
      </Modal>

      {/* Create Role Modal */}
      <Modal open={newRoleOpen} onClose={() => setNewRoleOpen(false)} title="ایجاد نقش سفارشی جدید">
        <form onSubmit={handleCreateRole} className="space-y-3 text-xs">
          <input
            required
            type="text"
            value={newRoleName}
            onChange={(e) => setNewRoleName(e.target.value)}
            placeholder="شناسه انگلیسی (مثلاً regional_auditor)"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <input
            required
            type="text"
            value={newRoleDisplay}
            onChange={(e) => setNewRoleDisplay(e.target.value)}
            placeholder="نام فارسی نقش (مثلاً بازرس منطقه‌ای)"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <textarea
            rows={2}
            value={newRoleDesc}
            onChange={(e) => setNewRoleDesc(e.target.value)}
            placeholder="شرح وظایف و مسئولیت‌ها..."
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button type="submit" className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white">
            ایجاد نقش
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
