"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Bot,
  Briefcase,
  FileSpreadsheet,
  Globe,
  Headphones,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  Printer,
  Settings2,
  ShieldCheck,
  Sun,
  TrendingUp,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABELS, formatFaNumber } from "@/lib/persian";
import { AiDrawer } from "@/components/ai/AiDrawer";
import { DemoBanner } from "@/components/ui/Badge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, roles, assignments, loading, theme, toggleTheme, logout, hasRole } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    apiFetch<unknown[]>("/notifications?per_page=1")
      .then((res) => {
        setUnreadCount(Number(res.meta?.unread_count || 0));
      })
      .catch(() => {});
  }, [user, pathname]);

  const navItems: NavItem[] = useMemo(() => {
    const canSeeAdmin = hasRole(["holding_admin", "holding_exec", "company_ceo"]);
    const canSeeSyncOnly = !canSeeAdmin && hasRole(["supervisor"]);
    const canSeeGis = !hasRole(["support_agent"]) || hasRole(["holding_admin", "holding_exec"]);
    const canSeeEffectiveness = hasRole([
      "holding_admin",
      "holding_exec",
      "company_ceo",
      "company_pm",
      "supervisor",
      "evaluator",
    ]);

    return [
      {
        href: "/dashboard",
        label: "داشبورد اختصاصی",
        icon: LayoutDashboard,
        visible: true,
      },
      {
        href: "/projects",
        label: "عملیات و پروژه‌ها",
        icon: Briefcase,
        visible: !hasRole("support_agent") || roles.length > 1,
      },
      {
        href: "/villages",
        label: "روستاها و امتیازدهی",
        icon: MapPin,
        visible: true,
      },
      {
        href: "/gis",
        label: "نقشه جامع GIS ایران",
        icon: MapIcon,
        visible: canSeeGis,
      },
      {
        href: "/effectiveness",
        label: "ارزیابی اثربخشی و پایداری",
        icon: TrendingUp,
        visible: canSeeEffectiveness,
      },
      {
        href: "/reports",
        label: "گزارش‌ها و خروجی Excel",
        icon: FileSpreadsheet,
        visible: true,
      },
      {
        href: "/support",
        label: "پیام‌رسانی، تیکتینگ و اعلان‌ها",
        icon: Headphones,
        visible: true,
      },
      {
        href: "/integrations",
        label: "تنظیمات پیامک و هوش مصنوعی",
        icon: Settings2,
        visible: hasRole(["holding_admin", "holding_exec"]),
      },
      {
        href: "/admin",
        label: canSeeSyncOnly ? "تعارض‌های همگام‌سازی" : "کاربران، دسترسی‌ها و امنیت",
        icon: ShieldCheck,
        visible: canSeeAdmin || canSeeSyncOnly,
      },
    ].filter((item) => item.visible);
  }, [hasRole, roles.length]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
        <div className="space-y-2 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
          <p className="text-xs font-medium text-[var(--text-secondary)]">در حال بارگذاری نشست کاربری...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const primaryRoleLabel = roles.map((r) => ROLE_LABELS[r] || r).join(" / ");
  const scopeTags = assignments
    .map((a) => a.company_name || a.province_name || (a.village_id ? `روستا #${a.village_id}` : null))
    .filter(Boolean);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center justify-between px-2">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-sm font-black text-white shadow-md">
              هـر
            </div>
            <div>
              <div className="text-sm font-extrabold text-[var(--text-primary)]">طرح هزار روستا</div>
              <div className="text-[11px] text-[var(--text-secondary)]">سامانه مدیریت عملیات</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-[var(--text-secondary)] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="shrink-0 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-xs">
          <div className="font-bold text-[var(--text-primary)]">{user.name}</div>
          <div className="mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            {primaryRoleLabel || "کاربر"}
          </div>
          {scopeTags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {scopeTags.slice(0, 3).map((tag, idx) => (
                <span
                  key={idx}
                  className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pl-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.href === "/support" && unreadCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? "bg-white text-emerald-700" : "bg-rose-500 text-white"
                    }`}
                  >
                    {formatFaNumber(unreadCount)}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-2 border-t border-[var(--border-color)] pt-3">
        <Link
          href="/public"
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
        >
          <Globe className="h-4 w-4 text-sky-600" />
          نمایش سایت عمومی
        </Link>
        <button
          type="button"
          onClick={async () => {
            await logout();
            router.replace("/login");
          }}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
        >
          <LogOut className="h-4 w-4" />
          خروج از حساب کاربری
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)]">
      {/* Desktop Sticky Fixed-Height Sidebar */}
      <aside className="no-print hidden w-72 shrink-0 border-l border-[var(--border-color)] bg-[var(--bg-surface)] p-4 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-[1100] flex lg:hidden">
          <div className="w-72 bg-[var(--bg-surface)] p-4 shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur-xs lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-[var(--border-color)] p-2 text-[var(--text-primary)] lg:hidden"
                aria-label="منو"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-base font-extrabold text-[var(--text-primary)] lg:text-lg">{title}</h1>
                {subtitle && <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
              >
                <Bot className="h-4 w-4" />
                <span className="hidden sm:inline">دستیار هوشمند AI</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                title="چاپ / خروجی PDF"
              >
                <Printer className="h-4 w-4" />
              </button>
              <Link
                href="/support"
                className="relative rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                title="اعلان‌ها"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -left-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {formatFaNumber(unreadCount)}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                title="تغییر تم روشن/تاریک"
              >
                {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 p-4 lg:p-6">
          {user.is_demo && <DemoBanner />}
          {children}
        </main>
      </div>

      <AiDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
