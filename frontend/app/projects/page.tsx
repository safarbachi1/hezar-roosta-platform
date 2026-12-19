"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LayoutGrid, List, Loader2, Plus, Search } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fetchVillagesForDistrict } from "@/lib/geo";
import { PROJECT_STATUS_LABELS, SECTOR_LABELS, formatFaNumber, formatRial } from "@/lib/persian";
import { GeoDivision, Organization, Project, Province, PublicVillage, Village } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBox, ClassificationBadge, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { JalaliDatePicker } from "@/components/ui/JalaliDatePicker";
import { Modal } from "@/components/ui/Modal";

export default function ProjectsPage() {
  const { user, hasRole, canViewFinancials } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [officialProvinces, setOfficialProvinces] = useState<GeoDivision[]>([]);
  const [officialCounties, setOfficialCounties] = useState<GeoDivision[]>([]);
  const [officialDistricts, setOfficialDistricts] = useState<GeoDivision[]>([]);
  const [officialVillages, setOfficialVillages] = useState<GeoDivision[]>([]);
  const [loadingOfficialVillages, setLoadingOfficialVillages] = useState(false);
  const [createProvId, setCreateProvId] = useState("");
  const [createCountyId, setCreateCountyId] = useState("");
  const [createDistrictId, setCreateDistrictId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState({
    company_id: "",
    village_id: "",
    sector: "agriculture",
    title: "",
    objectives: "",
    budget_rial: "2000000000",
    start_date: "",
    end_date: "",
    classification: "internal",
  });

  const canCreate = hasRole(["holding_admin", "holding_exec", "company_ceo", "company_pm"]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("per_page", "50");
      if (statusFilter) params.set("status", statusFilter);
      if (sectorFilter) params.set("sector", sectorFilter);
      if (companyFilter) params.set("company_id", companyFilter);
      if (provinceFilter) params.set("province_id", provinceFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await apiFetch<Project[]>(`/projects?${params.toString()}`);
      setProjects(res.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در دریافت فهرست پروژه‌ها.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sectorFilter, companyFilter, provinceFilter, searchQuery]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<Organization[]>("/iam/organizations"),
      apiFetch<Province[]>("/iam/provinces"),
      apiFetch<Village[]>("/villages?per_page=100"),
      apiFetch<GeoDivision[]>("/geo/provinces").catch(() => ({ data: [] as GeoDivision[] })),
    ])
      .then(([orgRes, provRes, vilRes, offProvRes]) => {
        setOrganizations((orgRes.data || []).filter((o) => o.type === "subsidiary"));
        setProvinces(provRes.data || []);
        setVillages(vilRes.data || []);
        setOfficialProvinces(offProvRes.data || []);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, loadProjects]);

  async function handleCreateProposal(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      let targetVillageId = Number(form.village_id);
      if (form.village_id.startsWith("div:")) {
        const divId = form.village_id.replace("div:", "");
        const offVil = officialVillages.find((v) => String(v.id) === divId);
        const offProv = officialProvinces.find((p) => String(p.id) === createProvId);
        const offCounty = officialCounties.find((c) => String(c.id) === createCountyId);
        const offDist = officialDistricts.find((d) => String(d.id) === createDistrictId);
        const existingMatch = offVil
          ? villages.find((v) => v.name === offVil.name && (!offProv || v.province?.name === offProv.name))
          : undefined;

        if (existingMatch) {
          targetVillageId = existingMatch.id;
        } else if (offVil) {
          const matchedProv = provinces.find((p) => offProv && p.name === offProv.name) || provinces[0];
          const matchedCounty = matchedProv?.counties?.find((c) => offCounty && c.name === offCounty.name);
          const aiProf = await apiFetch<{ village: PublicVillage }>("/public/villages/ai-profile", {
            method: "POST",
            body: {
              village_name: offVil.name,
              province_name: offProv?.name,
              county_name: offCounty?.name,
              district_name: offDist?.name,
            },
          }).catch(() => ({ data: { village: {} as PublicVillage } }));
          const vMeta = aiProf.data?.village || ({} as PublicVillage);
          const createdVil = await apiFetch<Village>("/villages", {
            method: "POST",
            body: {
              province_id: matchedProv?.id || 1,
              county_id: matchedCounty?.id || null,
              name: offVil.name,
              code: `VIL-${(offVil.code || String(offVil.id)).slice(-6)}`,
              lat: Number(vMeta.lat || matchedProv?.center_lat || 32.4279),
              lng: Number(vMeta.lng || matchedProv?.center_lng || 53.688),
              population: Number(vMeta.population || 1200),
              active_workforce: Number(vMeta.active_workforce || 550),
              water_status: vMeta.water_status || "moderate",
              water_score: Number(vMeta.water_score || 65),
              infrastructure_score: Number(vMeta.infrastructure_score || 65),
              agriculture_capacity: Number(vMeta.agriculture_capacity || 70),
              livestock_capacity: Number(vMeta.livestock_capacity || 60),
              fisheries_capacity: Number(vMeta.fisheries_capacity || 25),
              tourism_capacity: Number(vMeta.tourism_capacity || 55),
              market_access: Number(vMeta.market_access || 65),
              social_readiness: Number(vMeta.social_readiness || 72),
              primary_sector: form.sector || vMeta.primary_sector || "agriculture",
              selection_status: "candidate",
              classification: "public",
            },
          });
          targetVillageId = createdVil.data.id;
        }
      }

      await apiFetch<Project>("/projects", {
        method: "POST",
        body: {
          company_id: Number(form.company_id),
          village_id: targetVillageId,
          sector: form.sector,
          title: form.title,
          objectives: form.objectives,
          budget_rial: Number(form.budget_rial),
          start_date: form.start_date || null,
          end_date: form.end_date || null,
          classification: form.classification,
        },
      });
      setCreateOpen(false);
      setForm({
        company_id: "",
        village_id: "",
        sector: "agriculture",
        title: "",
        objectives: "",
        budget_rial: "2000000000",
        start_date: "",
        end_date: "",
        classification: "internal",
      });
      await loadProjects();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "خطا در ثبت پیشنهاد پروژه.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <AppShell
      title="مدیریت عملیات و چرخه عمر پروژه‌ها"
      subtitle="پروژه‌های در دسترس بر اساس محدوده دسترسی سازمانی و استانی (RBAC + ABAC)"
      actions={
        canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            ثبت پیشنهاد طرح جدید
          </button>
        )
      }
    >
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی عنوان یا کد پروژه..."
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-2 pr-9 pl-3 text-xs outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه وضعیت‌ها</option>
            {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه بخش‌ها</option>
            {Object.entries(SECTOR_LABELS)
              .filter(([k]) => k !== "holding")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
          <select
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه شرکت‌های تابعه</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
          <select
            value={provinceFilter}
            onChange={(e) => setProvinceFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="">همه استان‌ها</option>
            {provinces.map((prov) => (
              <option key={prov.id} value={prov.id}>
                {prov.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {error && <AlertBox variant="error">{error}</AlertBox>}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : projects.length === 0 ? (
        <Card>
          <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
            پروژه‌ای در محدوده دسترسی یا با فیلتر انتخابی یافت نشد.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              نمایش {formatFaNumber(projects.length)} پرونده و پروژه
            </span>
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
                  viewMode === "table"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                نمای ردیفی
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
                  viewMode === "cards"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                نمای کارتی
              </button>
            </div>
          </div>

          {viewMode === "table" ? (
            <Card>
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full text-right text-xs">
                  <thead className="sticky top-0 z-10 border-b border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-3 px-3">کد</th>
                      <th className="py-3 px-3">عنوان طرح / پروژه</th>
                      <th className="py-3 px-3">روستا / استان</th>
                      <th className="py-3 px-3">شرکت مجری</th>
                      <th className="py-3 px-3">بخش تخصصی</th>
                      <th className="py-3 px-3">پیشرفت فیزیکی</th>
                      {canViewFinancials() && <th className="py-3 px-3">بودجه مصوب</th>}
                      <th className="py-3 px-3">وضعیت</th>
                      <th className="py-3 px-3">اقدام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {projects.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--bg-subtle)]/50">
                        <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">{p.code}</td>
                        <td className="py-3 px-3 max-w-[240px]">
                          <div className="font-bold text-[var(--text-primary)] line-clamp-1">{p.title}</div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <ClassificationBadge classification={p.classification} />
                            {p.requires_holding_approval && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                مصوب هلدینگ
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {p.village?.name} ({p.village?.province?.name})
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">{p.company?.name || `#${p.company_id}`}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <SectorBadge sector={p.sector} />
                        </td>
                        <td className="py-3 px-3 min-w-[120px]">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {formatFaNumber(p.progress_pct, 1)}٪
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${Math.min(100, p.progress_pct)}%` }}
                            />
                          </div>
                        </td>
                        {canViewFinancials() && (
                          <td className="py-3 px-3 whitespace-nowrap font-bold">
                            {p.budget_rial !== undefined ? formatRial(p.budget_rial) : "—"}
                          </td>
                        )}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusBadge status={p.status} />
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Link
                            href={`/projects/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700"
                          >
                            مدیریت
                            <ArrowLeft className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-sm transition hover:border-emerald-400"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SectorBadge sector={p.sector} />
                    <StatusBadge status={p.status} />
                    <ClassificationBadge classification={p.classification} />
                  </div>
                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">{p.code}</span>
                </div>

                <h3 className="mt-3 text-base font-extrabold text-[var(--text-primary)]">{p.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{p.objectives}</p>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-canvas)] p-3 text-xs">
                  <div>
                    <span className="text-[var(--text-secondary)]">شرکت: </span>
                    <strong className="text-[var(--text-primary)]">{p.company?.name || `#${p.company_id}`}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">روستا: </span>
                    <strong className="text-[var(--text-primary)]">
                      {p.village?.name} ({p.village?.province?.name})
                    </strong>
                  </div>
                  {canViewFinancials() && p.budget_rial !== undefined && (
                    <>
                      <div>
                        <span className="text-[var(--text-secondary)]">بودجه مصوب: </span>
                        <strong>{formatRial(p.budget_rial)}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-secondary)]">هزینه ثبت‌شده: </span>
                        <strong>{formatRial(p.spent_rial)}</strong>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">پیشرفت فیزیکی</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatFaNumber(p.progress_pct, 1)}٪
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{ width: `${Math.min(100, p.progress_pct)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  {p.requires_holding_approval ? (
                    <span className="rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                      نیازمند تصویب هلدینگ
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      نسخه #{formatFaNumber(p.record_version)}
                    </span>
                  )}
                  <Link
                    href={`/projects/${p.id}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    مدیریت و جزئیات
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
          )}
        </div>
      )}

      {/* Create Proposal Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="ثبت پیشنهاد پروژه جدید"
        subtitle="پس از ثبت، طرح در وضعیت پیش‌نویس ایجاد می‌شود و قابل ارسال برای تصویب و ارزیابی AI است."
      >
        <form onSubmit={handleCreateProposal} className="space-y-3.5 text-xs">
          {createError && <AlertBox variant="error">{createError}</AlertBox>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">شرکت تابعه مجری *</label>
              <select
                required
                value={form.company_id}
                onChange={(e) => setForm({ ...form, company_id: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">انتخاب شرکت...</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">استان (تقسیمات کشوری ۱۴۰۴)</label>
              <select
                value={createProvId}
                onChange={async (e) => {
                  const pid = e.target.value;
                  setCreateProvId(pid);
                  setCreateCountyId("");
                  setCreateDistrictId("");
                  setOfficialCounties([]);
                  setOfficialDistricts([]);
                  setForm({ ...form, village_id: "" });
                  if (pid && officialProvinces.length > 0) {
                    try {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${pid}/children?types=2&per_page=100`);
                      setOfficialCounties(res.data || []);
                    } catch {
                      setOfficialCounties([]);
                    }
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">همه استان‌ها ({formatFaNumber(officialProvinces.length || provinces.length)})</option>
                {(officialProvinces.length > 0 ? officialProvinces : provinces).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">شهرستان</label>
              <select
                value={createCountyId}
                disabled={!createProvId}
                onChange={async (e) => {
                  const cid = e.target.value;
                  setCreateCountyId(cid);
                  setCreateDistrictId("");
                  setOfficialDistricts([]);
                  setForm({ ...form, village_id: "" });
                  if (cid) {
                    try {
                      const res = await apiFetch<GeoDivision[]>(`/geo/${cid}/children?types=3&per_page=100`);
                      setOfficialDistricts(res.data || []);
                    } catch {
                      setOfficialDistricts([]);
                    }
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 disabled:opacity-50"
              >
                <option value="">همه شهرستان‌های استان</option>
                {officialCounties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">بخش</label>
              <select
                value={createDistrictId}
                disabled={!createCountyId}
                onChange={async (e) => {
                  const did = e.target.value;
                  setCreateDistrictId(did);
                  setOfficialVillages([]);
                  setForm({ ...form, village_id: "" });
                  if (did) {
                    setLoadingOfficialVillages(true);
                    try {
                      const list = await fetchVillagesForDistrict(did);
                      setOfficialVillages(list);
                    } finally {
                      setLoadingOfficialVillages(false);
                    }
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 disabled:opacity-50"
              >
                <option value="">همه بخش‌ها</option>
                {officialDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">
                روستای هدف * {loadingOfficialVillages ? "(در حال بارگذاری...)" : ""}
              </label>
              <select
                required
                value={form.village_id}
                onChange={(e) => setForm({ ...form, village_id: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="">
                  {loadingOfficialVillages
                    ? "در حال دریافت لیست روستاها..."
                    : officialVillages.length > 0
                      ? `انتخاب روستا (${formatFaNumber(officialVillages.length)} مورد)...`
                      : "انتخاب روستا..."}
                </option>
                {villages
                  .filter((v) => {
                    const selectedOffProv = officialProvinces.find((p) => String(p.id) === createProvId);
                    const selectedOffCounty = officialCounties.find((c) => String(c.id) === createCountyId);
                    if (selectedOffProv && v.province?.name !== selectedOffProv.name) return false;
                    if (!selectedOffProv && createProvId && String(v.province_id) !== createProvId) return false;
                    if (selectedOffCounty && v.county?.name !== selectedOffCounty.name) return false;
                    return true;
                  })
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.province?.name}) — ثبت‌شده
                    </option>
                  ))}
                {officialVillages.map((ov) => (
                  <option key={`div-${ov.id}`} value={`div:${ov.id}`}>
                    {ov.name} {ov.division_type === 5 ? "(شهر)" : "(روستا)"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">بخش اقتصادی *</label>
              <select
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="agriculture">کشاورزی</option>
                <option value="livestock">دامپروری</option>
                <option value="fisheries">شیلات</option>
                <option value="tourism">گردشگری</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">سطح محرمانگی</label>
              <select
                value={form.classification}
                onChange={(e) => setForm({ ...form, classification: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <option value="public">عمومی (قابل انتشار در درگاه مردم)</option>
                <option value="internal">داخلی</option>
                <option value="confidential">محرمانه</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold">عنوان طرح *</label>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold">اهداف و شرح اقتصادی طرح *</label>
            <textarea
              required
              rows={3}
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">بودجه پیشنهادی (ریال) *</label>
              <input
                required
                type="number"
                min={1000000}
                value={form.budget_rial}
                onChange={(e) => setForm({ ...form, budget_rial: e.target.value })}
                dir="ltr"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">تاریخ شروع (شمسی)</label>
              <JalaliDatePicker
                value={form.start_date}
                onChange={(v) => setForm({ ...form, start_date: v })}
                placeholder="انتخاب تاریخ شروع..."
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">تاریخ پایان (شمسی)</label>
              <JalaliDatePicker
                value={form.end_date}
                onChange={(v) => setForm({ ...form, end_date: v })}
                placeholder="انتخاب تاریخ پایان..."
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {creating && <Loader2 className="h-4 w-4 animate-spin" />}
            ثبت پیش‌نویس پروژه
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
