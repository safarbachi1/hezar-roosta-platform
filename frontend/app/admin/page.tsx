"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  Building2,
  CheckCircle2,
  Columns3,
  FileSpreadsheet,
  GitMerge,
  Key,
  Loader2,
  Lock,
  MessageSquare,
  Network,
  Pencil,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { apiFetch, ApiError, downloadReportExport } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABELS, SECTOR_LABELS, formatFaDate, formatFaNumber } from "@/lib/persian";
import {
  ActiveSession,
  AuditLog,
  Organization,
  Permission,
  Project,
  Province,
  RegistrationFieldConfig,
  Role,
  SecuritySummary,
  SyncConflict,
  User as PlatformUser,
  Village,
} from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox } from "@/components/ui/Badge";
import { Card, StatCard } from "@/components/ui/Card";
import { JalaliDatePicker } from "@/components/ui/JalaliDatePicker";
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

function AdminPageContent() {
  const { user, hasRole } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const resolvedTab: AdminTab =
    urlTab && ["orgs", "users", "roles", "security", "sync"].includes(urlTab)
      ? (urlTab as AdminTab)
      : "orgs";
  const [tab, setTab] = useState<AdminTab>(resolvedTab);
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
  const [auditStatusFilter, setAuditStatusFilter] = useState("");
  const [auditEntityFilter, setAuditEntityFilter] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const AUDIT_PAGE_SIZE = 30;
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
  const [newUser, setNewUser] = useState({ name: "", username: "", email: "", phone: "", password: "", mfa_enabled: false });

  // Edit User & Send SMS Modals
  const [editUserTarget, setEditUserTarget] = useState<PlatformUser | null>(null);
  const [editUserForm, setEditUserForm] = useState({
    name: "",
    username: "",
    email: "",
    phone: "",
    national_id: "",
    education: "",
    province_name: "",
    county_name: "",
    village_name: "",
    password: "",
    mfa_enabled: false,
    is_active: true,
  });
  const [savingEditUser, setSavingEditUser] = useState(false);
  const [smsUserTarget, setSmsUserTarget] = useState<PlatformUser | null>(null);
  const [smsMessage, setSmsMessage] = useState("");
  const [sendingUserSms, setSendingUserSms] = useState(false);
  const [regFieldsModalOpen, setRegFieldsModalOpen] = useState(false);
  const [regFields, setRegFields] = useState<RegistrationFieldConfig[]>([]);
  const [savingRegFields, setSavingRegFields] = useState(false);

  // Assign Role / Village Lead (کمربسته) Modal
  const [assignTarget, setAssignTarget] = useState<PlatformUser | null>(null);
  const [assignRole, setAssignRole] = useState("village_lead");
  const [assignCompanyId, setAssignCompanyId] = useState("");
  const [assignProvinceId, setAssignProvinceId] = useState("");
  const [assignCountyFilter, setAssignCountyFilter] = useState("");
  const [assignVillageIds, setAssignVillageIds] = useState<number[]>([]);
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

  // Organization View Mode & Create/Edit Modal
  const [orgViewMode, setOrgViewMode] = useState<"columns" | "network">("columns");
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: "",
    type: "subsidiary" as "holding" | "subsidiary",
    sector: "agriculture",
    parent_id: "",
    national_id: "",
    description: "",
    is_active: true,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (urlTab && ["orgs", "users", "roles", "security", "sync"].includes(urlTab)) {
        setTab(urlTab as AdminTab);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [urlTab]);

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
      setNewUser({ name: "", username: "", email: "", phone: "", password: "", mfa_enabled: false });
      setFeedback("کاربر جدید ایجاد شد؛ اکنون می‌توانید نقش، روستا یا پروژه را به او منتسب کنید.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ایجاد کاربر.");
    }
  }

  async function handleSaveOrganization(e: React.FormEvent) {
    e.preventDefault();
    setSavingOrg(true);
    setError(null);
    try {
      const payload = {
        name: orgForm.name,
        type: orgForm.type,
        sector: orgForm.sector,
        parent_id: orgForm.parent_id ? Number(orgForm.parent_id) : null,
        national_id: orgForm.national_id || null,
        description: orgForm.description || null,
        is_active: orgForm.is_active,
      };
      if (editingOrg) {
        await apiFetch(`/iam/organizations/${editingOrg.id}`, {
          method: "PUT",
          body: payload,
        });
        setFeedback(`مشخصات «${orgForm.name}» با موفقیت به‌روزرسانی شد.`);
      } else {
        await apiFetch("/iam/organizations", {
          method: "POST",
          body: payload,
        });
        setFeedback(`واحد سازمانی «${orgForm.name}» با موفقیت ایجاد شد.`);
      }
      setOrgModalOpen(false);
      setEditingOrg(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ذخیره اطلاعات سازمان.");
    } finally {
      setSavingOrg(false);
    }
  }

  function openCreateOrgModal() {
    const holdingOrg = orgs.find((o) => o.type === "holding");
    setEditingOrg(null);
    setOrgForm({
      name: "",
      type: "subsidiary",
      sector: "agriculture",
      parent_id: holdingOrg ? String(holdingOrg.id) : "",
      national_id: "",
      description: "",
      is_active: true,
    });
    setOrgModalOpen(true);
  }

  function openEditOrgModal(org: Organization) {
    setEditingOrg(org);
    setOrgForm({
      name: org.name,
      type: org.type,
      sector: org.sector,
      parent_id: org.parent_id ? String(org.parent_id) : "",
      national_id: org.national_id || "",
      description: org.description || "",
      is_active: org.is_active ?? true,
    });
    setOrgModalOpen(true);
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

  async function handleSaveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editUserTarget) return;
    setSavingEditUser(true);
    setError(null);
    try {
      await apiFetch(`/iam/users/${editUserTarget.id}`, {
        method: "PUT",
        body: {
          name: editUserForm.name,
          username: editUserForm.username,
          email: editUserForm.email,
          phone: editUserForm.phone || null,
          national_id: editUserForm.national_id || null,
          education: editUserForm.education || null,
          province_name: editUserForm.province_name || null,
          county_name: editUserForm.county_name || null,
          village_name: editUserForm.village_name || null,
          mfa_enabled: editUserForm.mfa_enabled,
          is_active: editUserForm.is_active,
          ...(editUserForm.password.trim() ? { password: editUserForm.password.trim() } : {}),
        },
      });
      setEditUserTarget(null);
      setFeedback(`اطلاعات کاربر «${editUserForm.name}» با موفقیت ویرایش شد.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ویرایش اطلاعات کاربر.");
    } finally {
      setSavingEditUser(false);
    }
  }

  async function handleSendUserSms(e: React.FormEvent) {
    e.preventDefault();
    if (!smsUserTarget || !smsMessage.trim()) return;
    setSendingUserSms(true);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>(`/iam/users/${smsUserTarget.id}/send-sms`, {
        method: "POST",
        body: { message: smsMessage.trim() },
      });
      setSmsUserTarget(null);
      setSmsMessage("");
      setFeedback(res.data?.message || "پیامک به کاربر ارسال شد.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ارسال پیامک به کاربر.");
    } finally {
      setSendingUserSms(false);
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
              village_id: assignVillageIds.length === 1 ? assignVillageIds[0] : null,
              village_ids: assignVillageIds.length > 0 ? assignVillageIds : undefined,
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

  const auditEntityOptions = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((l) => {
      if (l.entity_type) set.add(l.entity_type);
    });
    return Array.from(set).sort();
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditActionFilter.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (q && !l.action.toLowerCase().includes(q) && !(l.user?.name || "").toLowerCase().includes(q) && !(l.ip_address || "").includes(q)) {
        return false;
      }
      if (auditStatusFilter && String(l.status_code ?? "") !== auditStatusFilter) {
        return false;
      }
      if (auditEntityFilter && (l.entity_type || "") !== auditEntityFilter) {
        return false;
      }
      return true;
    });
  }, [auditLogs, auditActionFilter, auditStatusFilter, auditEntityFilter]);

  const totalAuditPages = Math.max(1, Math.ceil(filteredAuditLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const paginatedAuditLogs = useMemo(() => {
    const start = (safeAuditPage - 1) * AUDIT_PAGE_SIZE;
    return filteredAuditLogs.slice(start, start + AUDIT_PAGE_SIZE);
  }, [filteredAuditLogs, safeAuditPage]);

  return (
    <AppShell
      title="مدیریت کاربران، دسترسی‌ها، امنیت و نشست‌ها"
      subtitle="ساختار سازمانی، کمربسته‌ها و تفویض اختیار، ماتریس مجوزها، نشست‌های فعال و گزارش ممیزی"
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
                onClick={() => {
                  const next = t.id as AdminTab;
                  setTab(next);
                  router.replace(`/admin?tab=${next}`, { scroll: false });
                  if (typeof window !== "undefined") {
                    window.dispatchEvent(new CustomEvent("hr-tab-change", { detail: next }));
                  }
                }}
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
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3">
                <div className="inline-flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setOrgViewMode("columns")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 transition ${
                      orgViewMode === "columns" ? "bg-emerald-600 text-white" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <Columns3 className="h-3.5 w-3.5" />
                    نمای ستونی
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrgViewMode("network")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 transition ${
                      orgViewMode === "network" ? "bg-emerald-600 text-white" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <Network className="h-3.5 w-3.5" />
                    نمای شبکه‌ای و سلسله‌مراتبی
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadReportExport("organizations", "xlsx")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    خروجی Excel ساختار
                  </button>
                  {canEditRoles && (
                    <button
                      type="button"
                      onClick={openCreateOrgModal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Plus className="h-4 w-4" />
                      افزودن سازمان / شرکت تابعه
                    </button>
                  )}
                </div>
              </div>

              {orgViewMode === "network" ? (
                <Card
                  title="نمودار شبکه‌ای ساختار هلدینگ و شرکت‌های تابعه"
                  subtitle="نمایش پیوندهای بالاسری هلدینگ با شرکت‌های تخصصی تابعه"
                >
                  <div className="relative overflow-x-auto py-6">
                    <div className="mx-auto flex min-w-[680px] max-w-5xl flex-col items-center gap-6">
                      {/* Top Holding / Parent Nodes */}
                      <div className="flex flex-wrap justify-center gap-4">
                        {orgs
                          .filter((o) => o.type === "holding" || !o.parent_id)
                          .map((holding) => (
                            <div
                              key={holding.id}
                              className="relative w-80 rounded-2xl border-2 border-emerald-500 bg-gradient-to-br from-emerald-600 to-teal-700 p-4 text-white shadow-lg transition hover:-translate-y-0.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                                    نهاد بالاسری • {SECTOR_LABELS[holding.sector] || holding.sector}
                                  </span>
                                  <div className="mt-1.5 text-sm font-black">{holding.name}</div>
                                  <div className="mt-1 text-[11px] text-emerald-100">{holding.description}</div>
                                </div>
                                {canEditRoles && (
                                  <button
                                    type="button"
                                    onClick={() => openEditOrgModal(holding)}
                                    className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                                    title="ویرایش"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>

                      {/* Animated SVG Connectors */}
                      <svg className="h-12 w-full max-w-4xl" viewBox="0 0 800 50" preserveAspectRatio="none">
                        <line
                          x1="400"
                          y1="0"
                          x2="400"
                          y2="25"
                          stroke="#10b981"
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                        />
                        <line
                          x1="100"
                          y1="25"
                          x2="700"
                          y2="25"
                          stroke="#10b981"
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                        />
                        {[100, 300, 500, 700].map((x) => (
                          <g key={x}>
                            <line
                              x1={x}
                              y1="25"
                              x2={x}
                              y2="50"
                              stroke="#0284c7"
                              strokeWidth="2.5"
                              strokeDasharray="5 4"
                            />
                            <circle cx={x} cy="25" r="4" fill="#10b981">
                              <animate attributeName="r" values="3;5;3" dur="2s" repeatCount="indefinite" />
                            </circle>
                          </g>
                        ))}
                      </svg>

                      {/* Subsidiary Nodes */}
                      <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {orgs
                          .filter((o) => o.type === "subsidiary" && o.parent_id)
                          .map((sub) => (
                            <div
                              key={sub.id}
                              className="group relative rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs shadow-sm transition-all hover:-translate-y-1 hover:border-sky-500 hover:shadow-md"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                                  {SECTOR_LABELS[sub.sector] || sub.sector}
                                </span>
                                {canEditRoles && (
                                  <button
                                    type="button"
                                    onClick={() => openEditOrgModal(sub)}
                                    className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                                    title="ویرایش"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="mt-2 font-extrabold text-[var(--text-primary)]">{sub.name}</div>
                              <div className="mt-1 line-clamp-2 text-[11px] leading-5 text-[var(--text-secondary)]">
                                {sub.description || "واحد تخصصی زیرمجموعه"}
                              </div>
                              <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-color)] pt-2 text-[10px] text-[var(--text-secondary)]">
                                <span>{sub.is_active === false ? "غیرفعال" : "فعال"}</span>
                                <span className="font-mono">{sub.national_id || `ORG-${sub.id}`}</span>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                </Card>
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  <Card title="ساختار هلدینگ و شرکت‌های تابعه تخصصی">
                    <div className="max-h-[460px] space-y-3 overflow-y-auto pl-1">
                      {orgs.map((org) => (
                        <div
                          key={org.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5 text-xs"
                        >
                          <div>
                            <div className="font-extrabold">{org.name}</div>
                            <div className="mt-0.5 text-[var(--text-secondary)]">{org.description}</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              {SECTOR_LABELS[org.sector] || org.sector}
                            </span>
                            {canEditRoles && (
                              <button
                                type="button"
                                onClick={() => openEditOrgModal(org)}
                                className="rounded-lg border border-[var(--border-color)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                                title="ویرایش سازمان"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card title="استان‌ها و شهرستان‌های عملیاتی">
                    <div className="grid max-h-[460px] gap-3 overflow-y-auto pl-1 sm:grid-cols-2">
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
            </div>
          )}

          {/* TAB 2: Users, Village Leads (کمربسته), Delegations & Offboarding */}
          {tab === "users" && canManageUsers && (
            <Card
              title="مدیریت کاربران، راهبران و کمربسته‌های روستا، و تفویض اختیار"
              subtitle="انتساب دقیق محدوده ABAC (شرکت، استان، روستای مشخص، پروژه مشخص و بازه زمانی تفویض)"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await apiFetch<{ fields: RegistrationFieldConfig[] }>("/public/registration-config");
                        setRegFields(res.data?.fields || []);
                      } catch {
                        setRegFields([]);
                      }
                      setRegFieldsModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                  >
                    تنظیم فیلدهای ثبت‌نام
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadReportExport("users", "xlsx")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    خروجی Excel کاربران
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateUserOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                    ایجاد کاربر جدید
                  </button>
                </div>
              }
            >
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-right text-xs">
                  <thead className="sticky top-0 z-10 border-b border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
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
                            <div className="text-[var(--text-secondary)]">
                              {u.username} {u.phone ? `• ${u.phone}` : ""}
                            </div>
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
                                  setEditUserTarget(u);
                                  setEditUserForm({
                                    name: u.name,
                                    username: u.username,
                                    email: u.email,
                                    phone: u.phone || "",
                                    national_id: u.national_id || "",
                                    education: u.education || "",
                                    province_name: u.province_name || "",
                                    county_name: u.county_name || "",
                                    village_name: u.village_name || "",
                                    password: "",
                                    mfa_enabled: Boolean(u.mfa_enabled),
                                    is_active: u.is_active ?? true,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1 text-[11px] font-bold hover:bg-[var(--bg-subtle)]"
                              >
                                <Pencil className="h-3.5 w-3.5 text-amber-600" />
                                ویرایش
                              </button>
                              {u.phone && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSmsUserTarget(u);
                                    setSmsMessage("");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  پیامک
                                </button>
                              )}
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
                                  setAssignCountyFilter("");
                                  const existingVIds = (u.role_assignments || [])
                                    .filter((a) => a.is_active && a.village_id)
                                    .map((a) => Number(a.village_id));
                                  setAssignVillageIds(Array.from(new Set(existingVIds)));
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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void downloadReportExport("roles", "xlsx")}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2 py-1.5 text-[11px] font-bold hover:bg-[var(--bg-subtle)]"
                        title="خروجی اکسل نقش‌ها"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                        Excel
                      </button>
                      {canEditRoles && (
                        <button
                          type="button"
                          onClick={() => setNewRoleOpen(true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                        >
                          <Plus className="h-3.5 w-3.5" /> نقش جدید
                        </button>
                      )}
                    </div>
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
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="sticky top-0 z-10 border-b border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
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
                          <td className="py-2.5 px-3 font-mono">#{formatFaNumber(s.id)}</td>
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
                        onChange={(e) => {
                          setAuditActionFilter(e.target.value);
                          setAuditPage(1);
                        }}
                        placeholder="جست‌وجوی رویداد، کاربر یا IP..."
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none"
                      />
                      <select
                        value={auditEntityFilter}
                        onChange={(e) => {
                          setAuditEntityFilter(e.target.value);
                          setAuditPage(1);
                        }}
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs outline-none"
                      >
                        <option value="">همه موجودیت‌ها</option>
                        {auditEntityOptions.map((ent) => (
                          <option key={ent} value={ent}>
                            {ent}
                          </option>
                        ))}
                      </select>
                      <select
                        value={auditStatusFilter}
                        onChange={(e) => {
                          setAuditStatusFilter(e.target.value);
                          setAuditPage(1);
                        }}
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs outline-none"
                      >
                        <option value="">همه کدها</option>
                        <option value="200">200</option>
                        <option value="201">201</option>
                        <option value="401">401</option>
                        <option value="403">403</option>
                        <option value="422">422</option>
                      </select>
                      {(auditActionFilter || auditEntityFilter || auditStatusFilter) && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuditActionFilter("");
                            setAuditEntityFilter("");
                            setAuditStatusFilter("");
                            setAuditPage(1);
                          }}
                          className="rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                        >
                          پاک کردن فیلتر
                        </button>
                      )}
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
                  <div className="max-h-[480px] overflow-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="sticky top-0 z-10 border-b border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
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
                        {paginatedAuditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="py-2 px-3 font-mono">{formatFaNumber(log.id)}</td>
                            <td className="py-2 px-3 font-mono font-bold text-sky-700 dark:text-sky-300">{log.action}</td>
                            <td className="py-2 px-3">{log.user?.name || "ناشناس"}</td>
                            <td className="py-2 px-3 font-mono text-[11px]">
                              {log.entity_type} {log.entity_id ? `#${formatFaNumber(log.entity_id)}` : ""}
                            </td>
                            <td className="py-2 px-3 font-mono">{formatFaNumber(log.status_code)}</td>
                            <td className="py-2 px-3 font-mono text-[11px]">{log.ip_address}</td>
                            <td className="py-2 px-3 font-mono text-[10px]" title={log.row_hash || ""}>
                              {log.row_hash ? `${log.row_hash.slice(0, 12)}...` : "—"}
                            </td>
                            <td className="py-2 px-3">{formatFaDate(log.created_at, true)}</td>
                          </tr>
                        ))}
                        {paginatedAuditLogs.length === 0 && (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-xs text-[var(--text-secondary)]">
                              رویدادی با فیلتر انتخابی یافت نشد.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-color)] pt-3 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      نمایش{" "}
                      <strong>
                        {filteredAuditLogs.length === 0 ? "۰" : formatFaNumber((safeAuditPage - 1) * AUDIT_PAGE_SIZE + 1)}
                      </strong>{" "}
                      تا{" "}
                      <strong>
                        {formatFaNumber(Math.min(safeAuditPage * AUDIT_PAGE_SIZE, filteredAuditLogs.length))}
                      </strong>{" "}
                      از <strong>{formatFaNumber(filteredAuditLogs.length)}</strong> ردیف (حداکثر ۳۰ ردیف در هر صفحه)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeAuditPage <= 1}
                        onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-1.5 font-bold transition hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                      >
                        صفحه قبلی
                      </button>
                      <span className="rounded-lg bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                        صفحه {formatFaNumber(safeAuditPage)} از {formatFaNumber(totalAuditPages)}
                      </span>
                      <button
                        type="button"
                        disabled={safeAuditPage >= totalAuditPages}
                        onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-1.5 font-bold transition hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                      >
                        صفحه بعدی
                      </button>
                    </div>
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
                onChange={(e) => {
                  setAssignProvinceId(e.target.value);
                  setAssignCountyFilter("");
                }}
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

          {(() => {
            const provVillages = assignProvinceId
              ? villages.filter((v) => String(v.province_id) === assignProvinceId)
              : villages;
            const countyOptions = Array.from(
              new Set(provVillages.map((v) => v.county?.name || "بخش مرکزی"))
            ).sort();
            const filteredVillages = assignCountyFilter
              ? provVillages.filter((v) => (v.county?.name || "بخش مرکزی") === assignCountyFilter)
              : provVillages;
            const allChecked =
              filteredVillages.length > 0 && filteredVillages.every((v) => assignVillageIds.includes(v.id));

            return (
              <div className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold">شهرستان / منطقه (فیلتر آبشاری)</label>
                    <select
                      value={assignCountyFilter}
                      onChange={(e) => setAssignCountyFilter(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2"
                    >
                      <option value="">همه شهرستان‌های استان انتخاب‌شده</option>
                      {countyOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">پروژه مشخص (اختیاری برای مجری/ناظر)</label>
                    <select
                      value={assignProjectId}
                      onChange={(e) => setAssignProjectId(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2"
                    >
                      <option value="">همه پروژه‌های محدوده</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="font-semibold">
                      روستاهای تحت پوشش کمربسته — چندانتخابی ({formatFaNumber(assignVillageIds.length)} مورد انتخاب‌شده)
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (allChecked) {
                            const remIds = new Set(filteredVillages.map((v) => v.id));
                            setAssignVillageIds((prev) => prev.filter((id) => !remIds.has(id)));
                          } else {
                            setAssignVillageIds((prev) => Array.from(new Set([...prev, ...filteredVillages.map((v) => v.id)])));
                          }
                        }}
                        className="text-[11px] font-bold text-emerald-700 hover:underline"
                      >
                        {allChecked ? "لغو انتخاب این لیست" : "انتخاب همه این منطقه"}
                      </button>
                      {assignVillageIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAssignVillageIds([])}
                          className="text-[11px] font-bold text-rose-600 hover:underline"
                        >
                          پاک کردن همه
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid max-h-44 gap-1.5 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 sm:grid-cols-2">
                    {filteredVillages.map((v) => {
                      const checked = assignVillageIds.includes(v.id);
                      return (
                        <label
                          key={v.id}
                          className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 transition ${
                            checked
                              ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                              : "border-transparent hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setAssignVillageIds((prev) =>
                                  e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id)
                                )
                              }
                            />
                            <span className="font-bold text-[var(--text-primary)]">{v.name}</span>
                          </div>
                          <span className="text-[10px] text-[var(--text-secondary)]">
                            {v.county?.name || v.province?.name}
                          </span>
                        </label>
                      );
                    })}
                    {filteredVillages.length === 0 && (
                      <div className="col-span-2 py-4 text-center text-[11px] text-[var(--text-secondary)]">
                        روستایی در این استان/شهرستان یافت نشد.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">شروع اعتبار تفویض (شمسی)</label>
              <JalaliDatePicker value={assignValidFrom} onChange={setAssignValidFrom} placeholder="تاریخ شروع..." />
            </div>
            <div>
              <label className="mb-1 block font-semibold">پایان اعتبار تفویض (شمسی)</label>
              <JalaliDatePicker value={assignValidUntil} onChange={setAssignValidUntil} placeholder="تاریخ پایان..." />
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

      {/* Create / Edit Organization Modal */}
      <Modal
        open={orgModalOpen}
        onClose={() => {
          setOrgModalOpen(false);
          setEditingOrg(null);
        }}
        title={editingOrg ? `ویرایش واحد سازمانی: ${editingOrg.name}` : "افزودن سازمان یا شرکت تابعه جدید"}
      >
        <form onSubmit={handleSaveOrganization} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">نام سازمان / شرکت *</label>
            <input
              required
              type="text"
              value={orgForm.name}
              onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
              placeholder="مثلاً: شرکت توسعه صنایع تبدیلی روستایی"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">نوع ساختار *</label>
              <select
                value={orgForm.type}
                onChange={(e) => setOrgForm({ ...orgForm, type: e.target.value as "holding" | "subsidiary" })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="holding">هلدینگ / نهاد بالاسری</option>
                <option value="subsidiary">شرکت تابعه تخصصی</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">حوزه تخصصی *</label>
              <select
                value={orgForm.sector}
                onChange={(e) => setOrgForm({ ...orgForm, sector: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="holding">هلدینگ و راهبری</option>
                <option value="agriculture">کشاورزی</option>
                <option value="livestock">دامپروری</option>
                <option value="fisheries">شیلات</option>
                <option value="tourism">گردشگری</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">سازمان بالاسری (Parent)</label>
              <select
                value={orgForm.parent_id}
                onChange={(e) => setOrgForm({ ...orgForm, parent_id: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">بدون بالاسری (ریشه)</option>
                {orgs
                  .filter((o) => !editingOrg || o.id !== editingOrg.id)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">شناسه ملی / کد سازمانی</label>
              <input
                type="text"
                value={orgForm.national_id}
                onChange={(e) => setOrgForm({ ...orgForm, national_id: e.target.value })}
                placeholder="1010..."
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">شرح مأموریت و وظایف</label>
            <textarea
              rows={2}
              value={orgForm.description}
              onChange={(e) => setOrgForm({ ...orgForm, description: e.target.value })}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={orgForm.is_active}
              onChange={(e) => setOrgForm({ ...orgForm, is_active: e.target.checked })}
            />
            واحد سازمانی فعال است
          </label>
          <button
            type="submit"
            disabled={savingOrg}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {savingOrg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editingOrg ? "ذخیره تغییرات سازمان" : "ثبت واحد سازمانی جدید"}
          </button>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editUserTarget)}
        onClose={() => setEditUserTarget(null)}
        title={editUserTarget ? `ویرایش مشخصات کاربر: ${editUserTarget.name}` : ""}
      >
        <form onSubmit={handleSaveEditUser} className="space-y-3 text-xs">
          <input
            required
            type="text"
            value={editUserForm.name}
            onChange={(e) => setEditUserForm({ ...editUserForm, name: e.target.value })}
            placeholder="نام و نام خانوادگی"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              type="text"
              value={editUserForm.username}
              onChange={(e) => setEditUserForm({ ...editUserForm, username: e.target.value })}
              placeholder="نام کاربری"
              dir="ltr"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
            />
            <input
              type="text"
              value={editUserForm.phone}
              onChange={(e) => setEditUserForm({ ...editUserForm, phone: e.target.value })}
              placeholder="شماره موبایل (0912...)"
              dir="ltr"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
            />
          </div>
          <input
            required
            type="email"
            value={editUserForm.email}
            onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })}
            placeholder="ایمیل"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={editUserForm.national_id}
              onChange={(e) => setEditUserForm({ ...editUserForm, national_id: e.target.value })}
              placeholder="کد ملی"
              dir="ltr"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
            />
            <input
              type="text"
              value={editUserForm.education}
              onChange={(e) => setEditUserForm({ ...editUserForm, education: e.target.value })}
              placeholder="تحصیلات"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={editUserForm.province_name}
              onChange={(e) => setEditUserForm({ ...editUserForm, province_name: e.target.value })}
              placeholder="استان"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
            <input
              type="text"
              value={editUserForm.county_name}
              onChange={(e) => setEditUserForm({ ...editUserForm, county_name: e.target.value })}
              placeholder="شهرستان"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
            <input
              type="text"
              value={editUserForm.village_name}
              onChange={(e) => setEditUserForm({ ...editUserForm, village_name: e.target.value })}
              placeholder="روستا"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>
          <input
            type="password"
            value={editUserForm.password}
            onChange={(e) => setEditUserForm({ ...editUserForm, password: e.target.value })}
            placeholder="رمز عبور جدید (در صورت عدم تغییر خالی بگذارید)"
            dir="ltr"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={editUserForm.is_active}
                onChange={(e) => setEditUserForm({ ...editUserForm, is_active: e.target.checked })}
              />
              حساب فعال است
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={editUserForm.mfa_enabled}
                onChange={(e) => setEditUserForm({ ...editUserForm, mfa_enabled: e.target.checked })}
              />
              احراز هویت دومرحله‌ای (MFA)
            </label>
          </div>
          <button
            type="submit"
            disabled={savingEditUser}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {savingEditUser ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            ذخیره تغییرات کاربر
          </button>
        </form>
      </Modal>

      {/* Send Direct SMS to User Modal */}
      <Modal
        open={Boolean(smsUserTarget)}
        onClose={() => setSmsUserTarget(null)}
        title={smsUserTarget ? `ارسال پیامک به ${smsUserTarget.name}` : ""}
        subtitle={smsUserTarget?.phone ? `شماره گیرنده: ${smsUserTarget.phone}` : undefined}
      >
        <form onSubmit={handleSendUserSms} className="space-y-3 text-xs">
          <textarea
            required
            rows={4}
            value={smsMessage}
            onChange={(e) => setSmsMessage(e.target.value)}
            placeholder="متن پیامک جهت ارسال به کاربر..."
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          />
          <button
            type="submit"
            disabled={sendingUserSms}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {sendingUserSms ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
            ارسال پیامک از طریق درگاه فعال
          </button>
        </form>
      </Modal>

      {/* Registration Fields Configurator Modal */}
      <Modal
        open={regFieldsModalOpen}
        onClose={() => setRegFieldsModalOpen(false)}
        title="مدیریت فیلدهای درخواستی ثبت‌نام کاربران"
        subtitle="مشخص کنید کدام فیلدها در فرم ثبت‌نام نمایش داده شوند و کدام یک اجباری یا اختیاری باشند"
      >
        <div className="space-y-3 text-xs">
          {regFields.map((f, idx) => (
            <div
              key={f.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3"
            >
              <div className="font-bold">{f.label}</div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={f.enabled}
                    onChange={(e) => {
                      const next = [...regFields];
                      next[idx] = { ...f, enabled: e.target.checked, required: e.target.checked ? f.required : false };
                      setRegFields(next);
                    }}
                  />
                  نمایش در فرم
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    disabled={!f.enabled}
                    checked={f.required}
                    onChange={(e) => {
                      const next = [...regFields];
                      next[idx] = { ...f, required: e.target.checked };
                      setRegFields(next);
                    }}
                  />
                  اجباری
                </label>
              </div>
            </div>
          ))}
          <button
            type="button"
            disabled={savingRegFields}
            onClick={async () => {
              setSavingRegFields(true);
              try {
                await apiFetch("/iam/settings/registration-fields", {
                  method: "PUT",
                  body: { fields: regFields },
                });
                setRegFieldsModalOpen(false);
                setFeedback("تنظیمات فیلدهای ثبت‌نام کاربران با موفقیت ذخیره شد.");
              } catch (err) {
                setError(err instanceof ApiError ? err.message : "خطا در ذخیره فیلدهای ثبت‌نام.");
              } finally {
                setSavingRegFields(false);
              }
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {savingRegFields ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            ذخیره تنظیمات ثبت‌نام
          </button>
        </div>
      </Modal>
    </AppShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs">در حال بارگذاری...</div>}>
      <AdminPageContent />
    </Suspense>
  );
}
