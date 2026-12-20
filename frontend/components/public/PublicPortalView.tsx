"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Accessibility,
  ArrowUp,
  Bot,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  FileSearch,
  Filter,
  Globe,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Navigation,
  Phone,
  Search,
  Send,
  Sparkles,
  Sun,
  Ticket as TicketIcon,
  TrendingUp,
  User as UserIcon,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { TopPerformersSection } from "@/components/analytics/TopPerformersSection";
import { useAuth } from "@/lib/auth-context";
import { fetchVillagesForDistrict, getProvinceCoords } from "@/lib/geo";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
  SECTOR_COLORS,
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  WATER_STATUS_LABELS,
  formatFaDate,
  formatFaNumber,
} from "@/lib/persian";
import {
  AiQueryResult,
  FeedbackTracking,
  GeoDivision,
  GeoFeature,
  GeoFeatureCollection,
  GeoZoneFeature,
  Province,
  PublicOverview,
  PublicProject,
  PublicVillage,
  Ticket,
} from "@/lib/types";
import type { MapStyleMode } from "@/components/gis/IranMap";
import { PublicAuthForm } from "@/components/auth/PublicAuthForm";
import { CarouselOuterArrows } from "@/components/public/CarouselArrows";
import { CinematicIntro } from "@/components/public/CinematicIntro";
import { InvestmentOpportunitiesSection } from "@/components/public/InvestmentOpportunitiesSection";
import { ProjectLifecycleFlow } from "@/components/projects/ProjectLifecycleFlow";
import { ProjectCoverArt, ProjectMediaGallery } from "@/components/public/ProjectMediaGallery";
import { AlertBox, DemoBanner, SectorBadge, StatusBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";

const IranMap = dynamic(() => import("@/components/gis/IranMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[480px] items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)]">
      در حال بارگذاری نقشه تعاملی ایران...
    </div>
  ),
});

interface GeoHierarchyResponse {
  provinces: Province[];
  villages: PublicVillage[];
}

function ProgressRing({ value, color = "#059669" }: { value: number; color?: string }) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
      <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3.5" className="text-slate-200 dark:text-slate-800" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <span className="absolute text-[10px] font-black text-[var(--text-primary)]">{formatFaNumber(clamped, 0)}٪</span>
    </div>
  );
}

export function PublicPortalView() {
  const router = useRouter();
  const { user, roles, theme, toggleTheme, logout, isPublicOnly } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);

  // Accessibility ("تنظیمات خوانایی") widget state
  const [a11yOpen, setA11yOpen] = useState(false);
  const [fontScale, setFontScale] = useState<90 | 100 | 112 | 125 | 138>(100);
  const [fontBold, setFontBold] = useState(false);
  const [a11yBg, setA11yBg] = useState<"default" | "white" | "cream" | "ice" | "dark">("default");
  const [a11yText, setA11yText] = useState<"default" | "dark" | "navy" | "emerald" | "white">("default");
  const [wideLineHeight, setWideLineHeight] = useState(false);
  const [highlightLinks, setHighlightLinks] = useState(false);

  // Cinematic Intro state
  const [showIntro, setShowIntro] = useState(false);

  // Citizen My Tickets state
  const [myTickets, setMyTickets] = useState<Ticket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [newTicketSubject, setNewTicketSubject] = useState("");
  const [newTicketDesc, setNewTicketDesc] = useState("");
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<string | null>(null);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const villagesStripRef = useRef<HTMLDivElement | null>(null);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [villagesPaused, setVillagesPaused] = useState(false);

  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [mapCollection, setMapCollection] = useState<GeoFeatureCollection | null>(null);
  const [villages, setVillages] = useState<PublicVillage[]>([]);
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [geoProvinces, setGeoProvinces] = useState<Province[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Category pill & cascading Iran Geo Locator (Province -> County -> District -> Village)
  const [sectorFilter, setSectorFilter] = useState("");
  const [statusPill, setStatusPill] = useState<"" | "completed" | "in_progress">("");
  const [officialProvinces, setOfficialProvinces] = useState<GeoDivision[]>([]);
  const [officialCounties, setOfficialCounties] = useState<GeoDivision[]>([]);
  const [officialDistricts, setOfficialDistricts] = useState<GeoDivision[]>([]);
  const [officialVillages, setOfficialVillages] = useState<GeoDivision[]>([]);
  const [selectedProvId, setSelectedProvId] = useState("");
  const [selectedCountyName, setSelectedCountyName] = useState("");
  const [selectedDistrictId, setSelectedDistrictId] = useState("");
  const [selectedGeoVillageId, setSelectedGeoVillageId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Map states
  const [mapShowVillages, setMapShowVillages] = useState(true);
  const [mapShowActive, setMapShowActive] = useState(true);
  const [mapShowCompleted, setMapShowCompleted] = useState(true);
  const [mapShowZones, setMapShowZones] = useState(true);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>("osm");
  const [focusFeatureId, setFocusFeatureId] = useState<string | null>(null);
  const [flyToCoords, setFlyToCoords] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [activeMapFeature, setActiveMapFeature] = useState<GeoFeature | null>(null);
  const [activeMapZone, setActiveMapZone] = useState<GeoZoneFeature | null>(null);

  // Detail Modals
  const [selectedProject, setSelectedProject] = useState<PublicProject | null>(null);
  const [selectedVillage, setSelectedVillage] = useState<PublicVillage | null>(null);
  const [villageDossierLoading, setVillageDossierLoading] = useState(false);
  const [villageAiSummary, setVillageAiSummary] = useState<string | null>(null);
  const [villageDossierSource, setVillageDossierSource] = useState<string | null>(null);

  // Citizen Feedback Form
  const [fbCategory, setFbCategory] = useState<"suggestion" | "complaint" | "question" | "appreciation">("suggestion");
  const [fbVillageId, setFbVillageId] = useState("");
  const [fbProjectId, setFbProjectId] = useState("");
  const [fbMessage, setFbMessage] = useState("");
  const [fbName, setFbName] = useState("");
  const [fbContact, setFbContact] = useState("");
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbSuccess, setFbSuccess] = useState<{
    tracking_code: string;
    status: string;
    assigned_company?: string | null;
  } | null>(null);

  // Tracking Lookup
  const [trackCode, setTrackCode] = useState("HR-1405-1001");
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackResult, setTrackResult] = useState<FeedbackTracking | null>(null);

  // Public AI Q&A
  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiQueryResult | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ovRes, mapRes, vilRes, prjRes, geoRes, offProvRes, portalCfgRes] = await Promise.all([
        apiFetch<PublicOverview>("/public/overview", { token: null }),
        apiFetch<GeoFeatureCollection>("/public/map", { token: null }),
        apiFetch<PublicVillage[]>("/public/villages?per_page=50", { token: null }),
        apiFetch<PublicProject[]>("/public/projects?per_page=50", { token: null }),
        apiFetch<GeoHierarchyResponse>("/public/geo-hierarchy", { token: null }),
        apiFetch<GeoDivision[]>("/geo/provinces", { token: null }).catch(() => ({ data: [] as GeoDivision[] })),
        apiFetch<{ intro_enabled: boolean }>("/public/portal-config", { token: null }).catch(() => ({
          data: { intro_enabled: true },
        })),
      ]);
      setOverview(ovRes.data);
      setMapCollection(mapRes.data);
      setVillages(vilRes.data || []);
      setProjects(prjRes.data || []);
      setGeoProvinces(geoRes.data?.provinces || []);
      setOfficialProvinces(offProvRes.data || []);
      if (
        portalCfgRes.data?.intro_enabled &&
        typeof window !== "undefined" &&
        !window.sessionStorage.getItem("hr_intro_played")
      ) {
        setShowIntro(true);
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "خطا در دریافت اطلاعات عمومی سامانه.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPortal();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPortal]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      if (total <= 0) {
        setScrollPct(0);
      } else {
        setScrollPct(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const loadMyTickets = useCallback(async () => {
    if (!user) return;
    setTicketsLoading(true);
    try {
      const res = await apiFetch<Ticket[]>("/tickets?per_page=20");
      setMyTickets(res.data || []);
    } catch {
      setMyTickets([]);
    } finally {
      setTicketsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!profileModalOpen || !user) return;
    const t = window.setTimeout(() => {
      void loadMyTickets();
    }, 0);
    return () => window.clearTimeout(t);
  }, [profileModalOpen, user, loadMyTickets]);

  useEffect(() => {
    if (typeof window !== "undefined" && user) {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("profile") === "1") {
        window.setTimeout(() => setProfileModalOpen(true), 0);
      }
    }
  }, [user]);

  async function handleCreateCitizenTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!newTicketSubject.trim() || !newTicketDesc.trim()) return;
    setCreatingTicket(true);
    setTicketFeedback(null);
    try {
      const res = await apiFetch<Ticket>("/tickets", {
        method: "POST",
        body: {
          category: "general",
          priority: "medium",
          subject: newTicketSubject.trim(),
          description: newTicketDesc.trim(),
        },
      });
      setNewTicketSubject("");
      setNewTicketDesc("");
      setTicketFeedback(`تیکت شما با کد رهگیری #${res.data.id} ثبت شد.`);
      await loadMyTickets();
    } catch {
      setTicketFeedback("خطا در ثبت تیکت پشتیبانی.");
    } finally {
      setCreatingTicket(false);
    }
  }

  // Auto-scroll horizontal carousels (pauses cleanly on hover)
  useEffect(() => {
    if (carouselPaused || projects.length === 0) return;
    const id = window.setInterval(() => {
      const el = carouselRef.current;
      if (!el) return;
      if (Math.abs(el.scrollLeft) + el.clientWidth >= el.scrollWidth - 20) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        el.scrollBy({ left: -340, behavior: "smooth" });
      }
    }, 3500);
    return () => window.clearInterval(id);
  }, [carouselPaused, projects.length]);

  useEffect(() => {
    if (villagesPaused || villages.length === 0) return;
    const id = window.setInterval(() => {
      const el = villagesStripRef.current;
      if (!el) return;
      if (Math.abs(el.scrollLeft) + el.clientWidth >= el.scrollWidth - 20) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        el.scrollBy({ left: -240, behavior: "smooth" });
      }
    }, 4200);
    return () => window.clearInterval(id);
  }, [villagesPaused, villages.length]);

  const activeOfficialProv = useMemo(
    () => officialProvinces.find((p) => String(p.id) === selectedProvId) || null,
    [officialProvinces, selectedProvId]
  );

  const activeProvinceObj = useMemo(() => {
    if (!selectedProvId) return null;
    const byId = geoProvinces.find((p) => String(p.id) === selectedProvId);
    if (byId) return byId;
    if (activeOfficialProv) {
      return geoProvinces.find((p) => p.name === activeOfficialProv.name) || null;
    }
    return null;
  }, [geoProvinces, selectedProvId, activeOfficialProv]);

  const activeProvName = activeOfficialProv?.name || activeProvinceObj?.name || "";

  const filteredMapFeatures = useMemo(() => {
    if (!mapCollection?.features) return [];
    return mapCollection.features.filter((f) => {
      const p = f.properties;
      const s = p.layer === "village" ? p.primary_sector : p.sector;
      if (sectorFilter && s !== sectorFilter) return false;
      if (activeProvName && p.province_name !== activeProvName) return false;
      if (statusPill && p.layer === "project" && p.status !== statusPill) return false;
      return true;
    });
  }, [mapCollection, sectorFilter, activeProvName, statusPill]);

  const filteredMapZones = useMemo(() => {
    if (!mapCollection?.zones) return [];
    if (!activeProvName) return mapCollection.zones;
    return mapCollection.zones.filter((z) => z.properties.province_name === activeProvName);
  }, [mapCollection, activeProvName]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (sectorFilter && p.sector !== sectorFilter) return false;
      if (statusPill && p.status !== statusPill) return false;
      if (activeProvName && p.province_name !== activeProvName) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          (p.village_name || "").toLowerCase().includes(q) ||
          (p.province_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, sectorFilter, statusPill, activeProvName, searchQuery]);

  async function openVillageDossier(
    baseVillage: Partial<PublicVillage> & { name: string },
    districtName?: string
  ) {
    const initial: PublicVillage = {
      id: baseVillage.id || 0,
      code: baseVillage.code || "DIV-1404",
      name: baseVillage.name,
      province_name: baseVillage.province_name || activeProvName || "—",
      county_name: baseVillage.county_name || selectedCountyName || "—",
      lat: Number(baseVillage.lat || 35.6892),
      lng: Number(baseVillage.lng || 51.389),
      primary_sector: baseVillage.primary_sector || "agriculture",
      selection_status: baseVillage.selection_status || "candidate",
      composite_score: Number(baseVillage.composite_score || 0),
      population: baseVillage.population ?? null,
      active_workforce: baseVillage.active_workforce ?? null,
      water_status: baseVillage.water_status ?? null,
      water_score: baseVillage.water_score ?? null,
      infrastructure_score: baseVillage.infrastructure_score ?? null,
      agriculture_capacity: baseVillage.agriculture_capacity ?? null,
      livestock_capacity: baseVillage.livestock_capacity ?? null,
      fisheries_capacity: baseVillage.fisheries_capacity ?? null,
      tourism_capacity: baseVillage.tourism_capacity ?? null,
      market_access: baseVillage.market_access ?? null,
      social_readiness: baseVillage.social_readiness ?? null,
      is_demo: Boolean(baseVillage.is_demo),
    };
    setSelectedVillage(initial);
    setVillageAiSummary(null);
    setVillageDossierSource(null);
    setVillageDossierLoading(true);
    try {
      const res = await apiFetch<{
        source: string;
        village: PublicVillage;
        ai_summary: string;
      }>("/public/villages/ai-profile", {
        method: "POST",
        token: null,
        body: {
          village_name: baseVillage.name,
          province_name: baseVillage.province_name || activeProvName || undefined,
          county_name: baseVillage.county_name || selectedCountyName || undefined,
          district_name: districtName || undefined,
        },
      });
      if (res.data?.village) {
        setSelectedVillage(res.data.village);
        setVillageAiSummary(res.data.ai_summary || null);
        setVillageDossierSource(res.data.source || "ai_estimated");
        if (res.data.village.lat && res.data.village.lng) {
          setFlyToCoords({ lat: Number(res.data.village.lat), lng: Number(res.data.village.lng), zoom: 10 });
        }
      }
    } catch {
      // Keep initial dossier visible if AI enrichment fails
    } finally {
      setVillageDossierLoading(false);
    }
  }

  async function handleSelectProvince(provId: string) {
    setSelectedProvId(provId);
    setSelectedCountyName("");
    setSelectedDistrictId("");
    setSelectedGeoVillageId("");
    setOfficialCounties([]);
    setOfficialDistricts([]);
    setOfficialVillages([]);
    setFocusFeatureId(null);

    const offProv = officialProvinces.find((p) => String(p.id) === provId);
    const prov =
      geoProvinces.find((p) => String(p.id) === provId) ||
      (offProv ? geoProvinces.find((p) => p.name === offProv.name) : undefined);

    const exactCoords = getProvinceCoords(offProv?.name || prov?.name);
    if (exactCoords) {
      setFlyToCoords({ lat: exactCoords.lat, lng: exactCoords.lng, zoom: 7 });
    } else if (prov?.center_lat && prov?.center_lng) {
      setFlyToCoords({ lat: Number(prov.center_lat), lng: Number(prov.center_lng), zoom: 7 });
    } else if (offProv) {
      const matchVillage = villages.find((v) => v.province_name === offProv.name);
      if (matchVillage) {
        setFlyToCoords({ lat: Number(matchVillage.lat), lng: Number(matchVillage.lng), zoom: 7 });
      }
    }

    if (provId) {
      try {
        const res = await apiFetch<GeoDivision[]>(`/geo/${provId}/children?types=2&per_page=100`, { token: null });
        setOfficialCounties(res.data || []);
      } catch {
        setOfficialCounties([]);
      }
    }
  }

  async function handleSelectCounty(countyId: string) {
    const countyObj = officialCounties.find((c) => String(c.id) === countyId);
    const countyName = countyObj?.name || countyId;
    setSelectedCountyName(countyName);
    setSelectedDistrictId("");
    setSelectedGeoVillageId("");
    setOfficialDistricts([]);
    setOfficialVillages([]);

    const matchVillage = villages.find(
      (v) => v.county_name === countyName && (!activeProvName || v.province_name === activeProvName)
    );
    if (matchVillage) {
      setFlyToCoords({ lat: Number(matchVillage.lat), lng: Number(matchVillage.lng), zoom: 9 });
    }

    if (countyObj?.id) {
      try {
        const res = await apiFetch<GeoDivision[]>(`/geo/${countyObj.id}/children?types=3&per_page=100`, {
          token: null,
        });
        setOfficialDistricts(res.data || []);
      } catch {
        setOfficialDistricts([]);
      }
    }
  }

  async function handleSelectDistrict(districtId: string) {
    setSelectedDistrictId(districtId);
    setSelectedGeoVillageId("");
    setOfficialVillages([]);
    if (!districtId) return;
    const list = await fetchVillagesForDistrict(districtId, null);
    setOfficialVillages(list);
  }

  function handleSelectGeoVillage(villageKey: string) {
    setSelectedGeoVillageId(villageKey);
    if (!villageKey) return;
    const registered = villages.find((v) => String(v.id) === villageKey);
    if (registered) {
      flyToOnMap(`village-${registered.id}`);
      void openVillageDossier(registered);
      return;
    }
    const offVil = officialVillages.find((v) => `div-${v.id}` === villageKey);
    if (offVil) {
      const distName = officialDistricts.find((d) => String(d.id) === selectedDistrictId)?.name;
      const existingByName = villages.find(
        (v) => v.name === offVil.name && (!activeProvName || v.province_name === activeProvName)
      );
      if (existingByName) {
        flyToOnMap(`village-${existingByName.id}`);
        void openVillageDossier(existingByName, distName);
      } else {
        void openVillageDossier(
          {
            name: offVil.name,
            code: offVil.code || `DIV-${offVil.id}`,
            province_name: activeProvName,
            county_name: selectedCountyName,
          },
          distName
        );
        mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  function flyToOnMap(featureId: string) {
    setFocusFeatureId(featureId);
    const found = mapCollection?.features?.find((f) => f.id === featureId) || null;
    if (found) {
      setActiveMapZone(null);
      setActiveMapFeature(found);
    }
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function scrollCarousel(dir: "next" | "prev") {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir === "next" ? -340 : 340, behavior: "smooth" });
  }

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    setFbSubmitting(true);
    setFbError(null);
    setFbSuccess(null);
    try {
      const res = await apiFetch<{ tracking_code: string; status: string; assigned_company?: string | null }>(
        "/public/feedback",
        {
          method: "POST",
          token: null,
          body: {
            category: fbCategory,
            village_id: fbVillageId ? Number(fbVillageId) : null,
            project_id: fbProjectId ? Number(fbProjectId) : null,
            message: fbMessage,
            reporter_name: fbName || null,
            reporter_contact: fbContact || null,
          },
        }
      );
      setFbSuccess(res.data);
      setTrackCode(res.data.tracking_code);
      setFbMessage("");
    } catch (err) {
      setFbError(err instanceof ApiError ? err.message : "خطا در ثبت پیام مردمی.");
    } finally {
      setFbSubmitting(false);
    }
  }

  async function handleTrackLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setTrackLoading(true);
    setTrackError(null);
    try {
      const res = await apiFetch<FeedbackTracking>(
        `/public/feedback/${encodeURIComponent(trackCode.trim())}`,
        { token: null }
      );
      setTrackResult(res.data);
    } catch (err) {
      setTrackResult(null);
      setTrackError(err instanceof ApiError ? err.message : "کد رهگیری یافت نشد.");
    } finally {
      setTrackLoading(false);
    }
  }

  async function handlePublicAiAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<AiQueryResult>("/public/ai-ask", {
        method: "POST",
        token: null,
        body: { query: aiQuery.trim() },
      });
      setAiResult(res.data);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : "خطا در دریافت پاسخ هوشمند عمومی.");
    } finally {
      setAiLoading(false);
    }
  }

  const bgMap: Record<typeof a11yBg, string> = {
    default: "",
    white: "#ffffff",
    cream: "#fef9ec",
    ice: "#eef6ff",
    dark: "#0f172a",
  };
  const textMap: Record<typeof a11yText, string> = {
    default: "",
    dark: "#0f172a",
    navy: "#1e3a8a",
    emerald: "#064e3b",
    white: "#f8fafc",
  };

  return (
    <div
      className={`min-h-screen bg-[var(--bg-canvas)] transition-all ${
        fontBold ? "font-semibold" : ""
      } ${wideLineHeight ? "leading-loose" : ""} ${
        highlightLinks ? "[&_a]:underline [&_a]:decoration-amber-400 [&_a]:underline-offset-4" : ""
      }`}
      style={{
        fontSize: `${fontScale}%`,
        ...(bgMap[a11yBg] ? { backgroundColor: bgMap[a11yBg] } : {}),
        ...(textMap[a11yText] ? { color: textMap[a11yText] } : {}),
      }}
    >
      <CinematicIntro
        enabled={showIntro}
        onComplete={() => {
          setShowIntro(false);
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem("hr_intro_played", "1");
          }
        }}
      />
      {/* Top Dark-Emerald Institutional Public Header (Profile on Right, Search Center, Logo on Left) */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/40 bg-[#0d2b26] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          {/* Right Side in RTL: Profile & Menu Pill + Dark Mode + Map Link */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 py-1 pr-1.5 pl-3 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                <UserIcon className="h-4 w-4" />
              </span>
              <span className="hidden sm:inline">{user ? user.name : "پروفایل و منو"}</span>
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-full border border-white/20 bg-white/10 p-2 hover:bg-white/20"
              title="تغییر تم"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <a
              href="#public-map"
              className="hidden items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold hover:bg-white/20 sm:inline-flex"
            >
              <Compass className="h-3.5 w-3.5 text-amber-300" />
              جستجو روی نقشه
            </a>
          </div>

          {/* Center: Search */}
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-emerald-200" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در طرح‌ها، روستاها یا استان‌ها (مثلاً ماسوله، گیلان...)"
              className="w-full rounded-full border border-white/15 bg-white/10 py-2 pr-9 pl-4 text-xs text-white placeholder:text-emerald-100/60 outline-none focus:border-amber-400 focus:bg-white/15"
            />
          </div>

          {/* Left Side in RTL: Brand Logo & Subtitle */}
          <div className="flex items-center gap-3">
            <div className="text-left sm:text-right">
              <div className="text-sm font-extrabold tracking-tight sm:text-base">طرح هزار روستا</div>
              <div className="text-[11px] text-emerald-200/80">پایش شفاف توسعه و خوداتکایی روستاهای ایران</div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-sm font-black text-slate-950 shadow-sm">
              هـر
            </div>
          </div>
        </div>

        {/* Horizontal Category Pill Strip */}
        <div className="border-t border-white/10 bg-[#09211d]">
          <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 text-xs lg:px-6">
            {[
              { label: "همه طرح‌ها", sector: "", status: "" as const },
              { label: "طرح‌های موفق و تکمیل‌شده", sector: "", status: "completed" as const },
              { label: "طرح‌های در حال اجرا", sector: "", status: "in_progress" as const },
              { label: "کشاورزی", sector: "agriculture", status: "" as const },
              { label: "دامپروری", sector: "livestock", status: "" as const },
              { label: "شیلات", sector: "fisheries", status: "" as const },
              { label: "گردشگری و بوم‌گردی", sector: "tourism", status: "" as const },
            ].map((pill) => {
              const active = sectorFilter === pill.sector && statusPill === pill.status;
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => {
                    setSectorFilter(pill.sector);
                    setStatusPill(pill.status);
                  }}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 font-bold transition ${
                    active
                      ? "bg-amber-400 text-slate-950 shadow-xs"
                      : "bg-white/10 text-emerald-100 hover:bg-white/20"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Slide-out Public Profile & Navigation Drawer (Smooth Animated Open & Close) */}
      <div
        className={`fixed inset-0 z-[1200] flex transition-opacity duration-300 ${
          drawerOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!drawerOpen}
      >
        <div
          className={`flex h-full w-80 max-w-[85vw] flex-col bg-[var(--bg-surface)] shadow-2xl transition-transform duration-300 ease-out ${
            drawerOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="bg-[#0d2b26] p-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-400 bg-white/10 text-amber-300">
                    <UserIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      {user ? user.name : "خوش آمدید به طرح هزار روستا"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-200">
                      {user
                        ? roles.map((r) => ROLE_LABELS[r] || r).join(" • ") || "کاربر سامانه"
                        : "درگاه شفافیت و مشارکت مردمی"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 flex gap-2">
                {user ? (
                  <>
                    {isPublicOnly() ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          setProfileModalOpen(true);
                        }}
                        className="flex-1 rounded-full bg-amber-400 px-3 py-2 text-center text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                      >
                        پروفایل و تیکت‌های من
                      </button>
                    ) : (
                      <Link
                        href="/dashboard"
                        onClick={() => setDrawerOpen(false)}
                        className="flex-1 rounded-full bg-amber-400 px-3 py-2 text-center text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                      >
                        ورود به پنل مدیریت
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await logout();
                        setDrawerOpen(false);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-full border border-white/25 px-3 py-2 text-xs font-bold text-white hover:bg-white/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      خروج
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    <LogIn className="h-4 w-4" />
                    ورود / ثبت‌نام (رمز یا پیامک)
                  </button>
                )}
              </div>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-4 text-xs font-bold text-[var(--text-primary)]">
              <a
                href="#top"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 transition hover:bg-[var(--bg-subtle)]"
              >
                <Globe className="h-4 w-4 text-emerald-600" />
                صفحه اصلی
              </a>
              <a
                href="#public-map"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 transition hover:bg-[var(--bg-subtle)]"
              >
                <Compass className="h-4 w-4 text-emerald-600" />
                جستجو روی نقشه تعاملی
              </a>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setAiModalOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-right transition hover:bg-[var(--bg-subtle)]"
              >
                <Bot className="h-4 w-4 text-emerald-600" />
                دستیار هوشمند عمومی AI
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setContactModalOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-right transition hover:bg-[var(--bg-subtle)]"
              >
                <MessageSquare className="h-4 w-4 text-emerald-600" />
                تماس با ما، پیشنهاد و پیگیری
              </button>
              <div className="my-2 border-t border-[var(--border-color)]" />
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  if (user && isPublicOnly()) {
                    setProfileModalOpen(true);
                  } else {
                    setAuthModalOpen(true);
                  }
                }}
                className="flex w-full items-center gap-3 rounded-xl bg-amber-50/70 px-3.5 py-2.5 text-right text-amber-900 transition hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-200"
              >
                <Sparkles className="h-4 w-4 text-amber-600" />
                {user ? "مشاهده پروفایل و تیکت‌های من" : "عضویت و ورود شهروندان / همکاران"}
              </button>
            </nav>
          </div>
          <div
            className={`flex-1 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-300 ${
              drawerOpen ? "opacity-100" : "opacity-0"
            }`}
            onClick={() => setDrawerOpen(false)}
          />
        </div>

      {/* Photorealistic Editorial Hero Banner */}
      <section id="top" className="relative overflow-hidden bg-emerald-900 pb-12 pt-10 text-white sm:pb-16 sm:pt-14">
        {/* Real Background Image with Brighter Balanced Emerald Veil */}
        <img
          src="/intro/village-real.jpg"
          alt="طرح هزار روستا"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#0a3c32]/72 via-[#0f4f42]/50 to-[#0a3c32]/38" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0a3c32]/55 to-transparent" />

        <div className="relative mx-auto max-w-7xl space-y-8 px-4 lg:px-6">
          {loadError && (
            <AlertBox variant="error" title="خطا در اتصال">
              {loadError}
            </AlertBox>
          )}

          <div className="animate-fade-up grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/35 bg-emerald-950/60 px-3.5 py-1.5 text-[11px] font-bold text-emerald-200 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                پایش زنده و شفاف توسعه و سرمایه‌گذاری در روستاهای ایران
              </div>
              <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-5xl sm:leading-[1.2]">
                آینده{" "}
                <span className="text-amber-300">اقتصاد مردمی</span>
                <br />
                از دل روستاهای ایران
              </h1>
              <p className="max-w-xl text-xs leading-7 text-slate-200 sm:text-sm">
                وضعیت اجرایی طرح‌ها، نقشه تعاملی استان‌ها و فرصت‌های سرمایه‌گذاری تأییدشده را به‌صورت شفاف، لحظه‌ای و مستند دنبال کنید.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <a
                  href="#public-map"
                  className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300"
                >
                  <Compass className="h-4 w-4" />
                  نقشه تعاملی ایران
                </a>
                <a
                  href="#investments-section"
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg transition hover:bg-emerald-500"
                >
                  <TrendingUp className="h-4 w-4" />
                  فرصت‌های سرمایه‌گذاری
                </a>
                <button
                  type="button"
                  onClick={() => setAiModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-slate-950/55 px-5 py-2.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-slate-900/80"
                >
                  <Bot className="h-4 w-4 text-emerald-300" />
                  دستیار هوشمند
                </button>
                {!user && (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-slate-950/45 px-5 py-2.5 text-xs font-bold text-amber-200 backdrop-blur-md transition hover:bg-amber-400/20"
                  >
                    <LogIn className="h-4 w-4" />
                    عضویت / ورود
                  </button>
                )}
              </div>
            </div>

            {/* Minimal Frosted KPI Panel */}
            <div className="lg:col-span-5">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/20 bg-white/15 shadow-2xl backdrop-blur-xl">
                {[
                  { label: "روستاهای شناسنامه‌دار", val: overview?.total_villages, icon: MapPin, color: "text-emerald-300" },
                  { label: "روستاهای منتخب نهایی", val: overview?.selected_villages, icon: CheckCircle2, color: "text-amber-300" },
                  { label: "طرح‌های منتشرشده", val: overview?.total_public_projects, icon: Layers, color: "text-sky-300" },
                  { label: "استان‌های تحت پوشش", val: overview?.provinces_covered, icon: Globe, color: "text-teal-300" },
                ].map((st) => {
                  const Icon = st.icon;
                  return (
                    <div
                      key={st.label}
                      className="flex flex-col justify-between bg-[#0a3c32]/52 p-5 backdrop-blur-md transition hover:bg-[#0a3c32]/65"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-300">{st.label}</span>
                        <Icon className={`h-4 w-4 shrink-0 ${st.color}`} />
                      </div>
                      <div className="mt-3 text-3xl font-black text-white tabular-nums">
                        {st.val !== undefined ? formatFaNumber(st.val) : "—"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-6 lg:px-6">
        <DemoBanner show={overview?.is_demo ?? true} message={overview?.demo_notice} />
        {/* Horizontal Visual Showcase Carousel of Projects with Media & Video Gallery */}
        <section className="group/carousel relative">
          <CarouselOuterArrows
            onScrollRight={() => scrollCarousel("prev")}
            onScrollLeft={() => scrollCarousel("next")}
          />
          <div className="rounded-3xl border border-amber-400/30 bg-gradient-to-l from-amber-50/70 via-[var(--bg-surface)] to-emerald-50/50 p-5 shadow-md dark:from-amber-950/20 dark:via-[var(--bg-surface)] dark:to-emerald-950/20">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                  <Camera className="h-3 w-3" /> ویترین میدانی و گالری تصویر و ویدئو
                </span>
                <h2 className="mt-1 text-base font-black text-[var(--text-primary)]">
                  طرح‌های موفق و در حال اجرای هزار روستا ({formatFaNumber(filteredProjects.length)} طرح)
                </h2>
              </div>
              <span className="hidden text-[11px] text-[var(--text-secondary)] md:inline">
                برای جابه‌جایی از فلش‌های کنار کادر استفاده کنید
              </span>
            </div>

            <div
              ref={carouselRef}
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
            className="flex min-h-[340px] items-stretch gap-4 overflow-x-auto pb-2 snap-x"
          >
            {filteredProjects.map((prj) => (
              <article
                key={prj.id}
                className="group flex w-80 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl"
              >
                <ProjectCoverArt sector={prj.sector} villageName={prj.village_name} className="h-36 shrink-0" />
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-[10px] text-[var(--text-secondary)]">
                        {prj.code} • {prj.province_name}
                      </div>
                      <h3 className="mt-0.5 h-10 line-clamp-2 text-xs font-extrabold leading-5 text-[var(--text-primary)]">
                        {prj.title}
                      </h3>
                    </div>
                    <ProgressRing value={prj.progress_pct} color={SECTOR_COLORS[prj.sector]} />
                  </div>

                  <div className="flex min-h-[26px] flex-wrap items-center gap-1.5">
                    <SectorBadge sector={prj.sector} />
                    <StatusBadge status={prj.status} />
                  </div>

                  <p className="h-10 line-clamp-2 text-[11px] leading-5 text-[var(--text-secondary)]">
                    {prj.objectives}
                  </p>

                  <div className="mt-auto flex items-center gap-2 border-t border-[var(--border-color)] pt-2.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedProject(prj)}
                      className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white transition hover:bg-emerald-700"
                    >
                      گالری و مسیر اجرا
                    </button>
                    <button
                      type="button"
                      onClick={() => flyToOnMap(`project-${prj.id}`)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] px-2.5 py-2 font-bold text-sky-700 hover:bg-sky-50 dark:text-sky-300"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      نقشه
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          </div>
        </section>

        {/* Interactive Iran Map + Live Selected Project/Village Detail Panel */}
        <section id="public-map" ref={mapSectionRef} className="scroll-mt-32">
          <Card
            title="نقشه تعاملی پراکندگی طرح‌ها و مناطق ایران"
            subtitle="با انتخاب استان، شهرستان یا کلیک روی هر نشانگر، موقعیت با حرکت روان نمایش داده می‌شود"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[11px] font-bold">
                  {([
                    ["osm", "معابر"],
                    ["topo", "توپوگرافی"],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMapStyle(key)}
                      className={`px-2.5 py-1 transition ${
                        mapStyle === key ? "bg-sky-600 text-white" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Layers className="h-3.5 w-3.5" />
                  {formatFaNumber(filteredMapFeatures.length)} نقطه فعال
                </span>
              </div>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowZones} onChange={(e) => setMapShowZones(e.target.checked)} className="accent-sky-600" />
                  پهنه‌های استانی
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowVillages} onChange={(e) => setMapShowVillages(e.target.checked)} className="accent-teal-600" />
                  روستاها
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowActive} onChange={(e) => setMapShowActive(e.target.checked)} className="accent-sky-600" />
                  طرح‌های در جریان
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={mapShowCompleted} onChange={(e) => setMapShowCompleted(e.target.checked)} className="accent-emerald-600" />
                  تکمیل‌شده
                </label>
              </div>

              {/* Cascading Iran Divisions Bar right above Map for instant live fly-to */}
              <div className="grid gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs sm:grid-cols-4">
                <select
                  value={selectedProvId}
                  onChange={(e) => void handleSelectProvince(e.target.value)}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 font-bold outline-none focus:border-emerald-600"
                >
                  <option value="">
                    ۱. انتخاب استان ({formatFaNumber(officialProvinces.length || geoProvinces.length)})
                  </option>
                  {(officialProvinces.length > 0 ? officialProvinces : geoProvinces).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={officialCounties.find((c) => c.name === selectedCountyName)?.id || ""}
                  onChange={(e) => void handleSelectCounty(e.target.value)}
                  disabled={!selectedProvId}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 font-bold outline-none disabled:opacity-50"
                >
                  <option value="">۲. انتخاب شهرستان ({formatFaNumber(officialCounties.length)})</option>
                  {officialCounties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedDistrictId}
                  onChange={(e) => void handleSelectDistrict(e.target.value)}
                  disabled={!selectedCountyName}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 font-bold outline-none disabled:opacity-50"
                >
                  <option value="">۳. انتخاب بخش ({formatFaNumber(officialDistricts.length)})</option>
                  {officialDistricts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedGeoVillageId}
                  onChange={(e) => handleSelectGeoVillage(e.target.value)}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 font-bold outline-none"
                >
                  <option value="">
                    ۴. انتخاب روستا / آبادی ({formatFaNumber(officialVillages.length || villages.length)})
                  </option>
                  {officialVillages.length > 0
                    ? officialVillages.map((v) => (
                        <option key={`div-${v.id}`} value={`div-${v.id}`}>
                          {v.name}
                        </option>
                      ))
                    : villages
                        .filter((v) => !activeProvName || v.province_name === activeProvName)
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.province_name})
                          </option>
                        ))}
                </select>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  {loading ? (
                    <div className="flex h-[480px] items-center justify-center rounded-2xl border border-[var(--border-color)]">
                      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                    </div>
                  ) : (
                    <IranMap
                      features={filteredMapFeatures}
                      zones={filteredMapZones}
                      heightClass="h-[480px]"
                      showVillages={mapShowVillages}
                      showActiveProjects={mapShowActive}
                      showCompletedProjects={mapShowCompleted}
                      showZones={mapShowZones}
                      mapStyle={mapStyle}
                      focusFeatureId={focusFeatureId}
                      flyToCoords={flyToCoords}
                      onSelectFeature={(f) => {
                        setActiveMapZone(null);
                        setActiveMapFeature(f);
                        if (f.id) setFocusFeatureId(f.id);
                      }}
                      onSelectZone={(z) => {
                        setActiveMapFeature(null);
                        setActiveMapZone(z);
                      }}
                      onResetView={() => {
                        setSectorFilter("");
                        setStatusPill("");
                        setSelectedProvId("");
                        setSelectedCountyName("");
                        setSelectedGeoVillageId("");
                        setFocusFeatureId(null);
                        setFlyToCoords(null);
                        setActiveMapFeature(null);
                        setActiveMapZone(null);
                      }}
                    />
                  )}
                </div>

                <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 text-xs lg:col-span-4">
                  {activeMapFeature ? (
                    <div className="animate-fade-up space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          {activeMapFeature.properties.code}
                        </span>
                        {activeMapFeature.properties.layer === "project" && activeMapFeature.properties.status && (
                          <StatusBadge status={activeMapFeature.properties.status} />
                        )}
                      </div>
                      <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                        {activeMapFeature.properties.layer === "village"
                          ? `روستای ${activeMapFeature.properties.name}`
                          : activeMapFeature.properties.title}
                      </h3>
                      {activeMapFeature.properties.layer === "project" ? (
                        <>
                          <ProjectCoverArt
                            sector={activeMapFeature.properties.sector || "agriculture"}
                            villageName={activeMapFeature.properties.village_name}
                            className="h-28 rounded-xl"
                          />
                          <div>شرکت مجری: <strong>{activeMapFeature.properties.company_name}</strong></div>
                          <div>استان / روستا: <strong>{activeMapFeature.properties.province_name} • {activeMapFeature.properties.village_name}</strong></div>
                          <div className="flex items-center justify-between rounded-xl bg-[var(--bg-surface)] p-3">
                            <span>پیشرفت فیزیکی</span>
                            <ProgressRing
                              value={Number(activeMapFeature.properties.progress_pct || 0)}
                              color={SECTOR_COLORS[activeMapFeature.properties.sector || "agriculture"]}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const found = projects.find((pr) => pr.id === activeMapFeature.properties.entity_id);
                              if (found) setSelectedProject(found);
                            }}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700"
                          >
                            <Eye className="h-4 w-4" />
                            باز کردن گالری و مسیر پیشرفت
                          </button>
                        </>
                      ) : (
                        <>
                          <div>استان: <strong>{activeMapFeature.properties.province_name}</strong></div>
                          <div>امتیاز ارزیابی روستا: <strong>{formatFaNumber(activeMapFeature.properties.composite_score, 1)} از ۱۰۰</strong></div>
                          <div>وضعیت: <strong>{SELECTION_STATUS_LABELS[activeMapFeature.properties.selection_status || ""] || activeMapFeature.properties.selection_status}</strong></div>
                          {Array.isArray(activeMapFeature.properties.involved_companies) &&
                            activeMapFeature.properties.involved_companies.length > 0 && (
                              <div>
                                شرکت‌های دخیل و فعال:{" "}
                                <strong className="text-emerald-700 dark:text-emerald-300">
                                  {activeMapFeature.properties.involved_companies.join("، ")}
                                </strong>
                              </div>
                            )}
                          <button
                            type="button"
                            onClick={() => {
                              const found = villages.find((vl) => vl.id === activeMapFeature.properties.entity_id);
                              if (found) {
                                void openVillageDossier(found);
                              } else {
                                const [lng, lat] = activeMapFeature.geometry.coordinates;
                                void openVillageDossier({
                                  id: activeMapFeature.properties.entity_id,
                                  code: activeMapFeature.properties.code,
                                  name: activeMapFeature.properties.name || "روستای منتخب",
                                  province_name: activeMapFeature.properties.province_name,
                                  primary_sector: activeMapFeature.properties.primary_sector || "agriculture",
                                  selection_status: activeMapFeature.properties.selection_status || "selected",
                                  composite_score: Number(activeMapFeature.properties.composite_score || 0),
                                  lat,
                                  lng,
                                });
                              }
                            }}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 font-bold text-white hover:bg-teal-700"
                          >
                            <Eye className="h-4 w-4" />
                            مشاهده شناسنامه روستا
                          </button>
                        </>
                      )}
                    </div>
                  ) : activeMapZone ? (
                    <div className="animate-fade-up space-y-2.5">
                      <div className="text-sm font-extrabold text-sky-700 dark:text-sky-300">
                        استان {activeMapZone.properties.province_name}
                      </div>
                      <div>روستاهای منتشرشده: <strong>{formatFaNumber(activeMapZone.properties.villages_count)}</strong></div>
                      <div>طرح‌های عمومی: <strong>{formatFaNumber(activeMapZone.properties.projects_count)}</strong></div>
                      <div>میانگین پیشرفت: <strong>{formatFaNumber(activeMapZone.properties.avg_progress_pct, 1)}٪</strong></div>
                      <button
                        type="button"
                        onClick={() => handleSelectProvince(String(activeMapZone.properties.province_id))}
                        className="w-full rounded-xl bg-sky-600 px-3 py-2 font-bold text-white"
                      >
                        تمرکز روی استان
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 text-[var(--text-secondary)]">
                      <div className="font-bold text-[var(--text-primary)]">مشاهده جزئیات روی نقشه</div>
                      <p>روی هر نقطه یا پهنه استان کلیک کنید تا مشخصات طرح، شرکت مجری و گالری تصویری آن اینجا باز شود.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </section>

        {/* Horizontal Strip: Selected Villages & Provinces */}
        <section className="group/carousel relative space-y-3">
          <CarouselOuterArrows
            onScrollRight={() => villagesStripRef.current?.scrollBy({ left: 280, behavior: "smooth" })}
            onScrollLeft={() => villagesStripRef.current?.scrollBy({ left: -280, behavior: "smooth" })}
          />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[var(--text-primary)]">روستاهای منتخب و کانون‌های اجرایی ایران</h2>
            <span className="text-xs text-[var(--text-secondary)]">برای حرکت نقشه روی هر روستا کلیک کنید</span>
          </div>
          <div
            ref={villagesStripRef}
            onMouseEnter={() => setVillagesPaused(true)}
            onMouseLeave={() => setVillagesPaused(false)}
            className="flex items-stretch gap-3 overflow-x-auto pb-2"
          >
            {villages.map((vil) => (
              <button
                key={vil.id}
                type="button"
                onClick={() => {
                  flyToOnMap(`village-${vil.id}`);
                  void openVillageDossier(vil);
                }}
                className="village-gradient-stroke group w-56 shrink-0 text-right hover:-translate-y-0.5"
              >
                <div className="village-gradient-stroke-inner flex flex-col">
                  <ProjectCoverArt sector={vil.primary_sector} villageName={vil.name} className="h-24 shrink-0" />
                  <div className="flex flex-1 flex-col justify-between p-3 text-xs">
                    <div className="line-clamp-1 font-extrabold text-[var(--text-primary)]">روستای {vil.name}</div>
                    <div className="mt-1 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                      {vil.province_name} • امتیاز {formatFaNumber(vil.composite_score, 1)}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* AI-Powered Investment Opportunities Section */}
        <InvestmentOpportunitiesSection
          onShowOnMap={(lat, lng) => {
            setFlyToCoords({ lat, lng, zoom: 11 });
            mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />

        {/* Citizen Voice: Public AI + Feedback + Tracking */}
        <section id="citizen-voice" className="grid scroll-mt-24 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <Card
              title="دستیار هوشمند عمومی طرح هزار روستا"
              subtitle="پاسخگویی بر اساس اطلاعات منتشرشده عمومی با ذکر منبع"
            >
              <form onSubmit={handlePublicAiAsk} className="space-y-3">
                <textarea
                  rows={3}
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder="مثلاً: طرح هزار روستا در چه حوزه‌هایی فعالیت دارد؟"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                  پرسش از دستیار عمومی
                </button>
              </form>

              {aiError && (
                <div className="mt-3">
                  <AlertBox variant="error">{aiError}</AlertBox>
                </div>
              )}

              {aiResult && (
                <div className="animate-fade-up mt-4 space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs dark:border-indigo-800 dark:bg-indigo-950/30">
                  <div className="flex items-center justify-between font-bold">
                    <span>پاسخ مستند</span>
                    <span>اطمینان: {formatFaNumber(Math.round((aiResult.confidence || 0) * 100))}٪</span>
                  </div>
                  <p className="leading-6">{aiResult.answer}</p>
                </div>
              )}
            </Card>

            <Card title="پیگیری کد رهگیری درخواست مردمی">
              <form onSubmit={handleTrackLookup} className="flex gap-2">
                <input
                  type="text"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  dir="ltr"
                  placeholder="HR-1405-1001"
                  className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={trackLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
                >
                  {trackLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />}
                  استعلام
                </button>
              </form>
              {trackError && <div className="mt-3"><AlertBox variant="error">{trackError}</AlertBox></div>}
              {trackResult && (
                <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span className="font-mono text-emerald-700 dark:text-emerald-400">{trackResult.tracking_code}</span>
                    <span>{FEEDBACK_STATUS_LABELS[trackResult.status] || trackResult.status}</span>
                  </div>
                  <div>دسته‌بندی: {FEEDBACK_CATEGORY_LABELS[trackResult.category] || trackResult.category}</div>
                  {trackResult.assigned_company && <div>واحد مسئول: {trackResult.assigned_company}</div>}
                  {trackResult.public_response && <div className="rounded-lg bg-[var(--bg-surface)] p-2">{trackResult.public_response}</div>}
                </div>
              )}
            </Card>
          </div>

          <div className="lg:col-span-7">
            <Card title="ثبت نظر، پیشنهاد یا شکایت مردمی" subtitle="درخواست شما به شرکت تخصصی مربوط ارجاع داده می‌شود و کد رهگیری دریافت می‌کنید">
              <form onSubmit={handleSubmitFeedback} className="space-y-4">
                {fbError && <AlertBox variant="error">{fbError}</AlertBox>}
                {fbSuccess && (
                  <AlertBox variant="success" title="درخواست ثبت شد">
                    کد رهگیری: <strong className="font-mono underline">{fbSuccess.tracking_code}</strong>
                  </AlertBox>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    value={fbCategory}
                    onChange={(e) => setFbCategory(e.target.value as "suggestion" | "complaint" | "question" | "appreciation")}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    {Object.entries(FEEDBACK_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <select
                    value={fbVillageId}
                    onChange={(e) => setFbVillageId(e.target.value)}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <option value="">روستای مرتبط (اختیاری)</option>
                    {villages.map((v) => (
                      <option key={v.id} value={v.id}>{v.name} ({v.province_name})</option>
                    ))}
                  </select>
                  <select
                    value={fbProjectId}
                    onChange={(e) => setFbProjectId(e.target.value)}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <option value="">طرح مرتبط (اختیاری)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>

                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  placeholder="متن نظر یا گزارش خود را بنویسید..."
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={fbName}
                    onChange={(e) => setFbName(e.target.value)}
                    placeholder="نام (اختیاری)"
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={fbContact}
                    onChange={(e) => setFbContact(e.target.value)}
                    placeholder="شماره تماس / ایمیل (محرمانه)"
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={fbSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  {fbSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  ارسال و دریافت کد رهگیری
                </button>
              </form>
            </Card>
          </div>
        </section>

        {/* Top Performers Public Section (Above Footer) */}
        <TopPerformersSection variant="public" endpoint="/public/top-performers" />
      </main>

      {/* Rich Project Detail + Media Gallery + Animated Lifecycle Flow Modal */}
      <Modal
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        title={selectedProject ? `پرونده و گالری میدانی: ${selectedProject.title}` : ""}
        maxWidth="max-w-4xl"
      >
        {selectedProject && (
          <div className="space-y-5 text-xs">
            <ProjectMediaGallery
              sector={selectedProject.sector}
              projectTitle={selectedProject.title}
              villageName={selectedProject.village_name}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SectorBadge sector={selectedProject.sector} />
                <StatusBadge status={selectedProject.status} />
                <span className="font-mono text-[var(--text-secondary)]">{selectedProject.code}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = selectedProject.id;
                  setSelectedProject(null);
                  flyToOnMap(`project-${id}`);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 font-bold text-white"
              >
                <Navigation className="h-3.5 w-3.5" />
                نمایش روی نقشه
              </button>
            </div>

            <ProjectLifecycleFlow
              status={selectedProject.status}
              progressPct={selectedProject.progress_pct}
              compact
            />

            <p className="rounded-2xl bg-[var(--bg-canvas)] p-4 leading-7">{selectedProject.objectives}</p>

            <div className="grid gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-2">
              <div>شرکت مجری: <strong>{selectedProject.company_name || "—"}</strong></div>
              <div>روستا و استان: <strong>{selectedProject.village_name} ({selectedProject.province_name})</strong></div>
              <div>شروع (شمسی): <strong>{formatFaDate(selectedProject.start_date)}</strong></div>
              <div>پایان برنامه‌ریزی‌شده (شمسی): <strong>{formatFaDate(selectedProject.end_date)}</strong></div>
              <div>وضعیت: <strong>{PROJECT_STATUS_LABELS[selectedProject.status]}</strong></div>
              <div>پیشرفت فیزیکی: <strong>{formatFaNumber(selectedProject.progress_pct, 1)}٪</strong></div>
            </div>
          </div>
        )}
      </Modal>

      {/* Public Village Detail Modal */}
      <Modal
        open={Boolean(selectedVillage)}
        onClose={() => setSelectedVillage(null)}
        title={selectedVillage ? `شناسنامه جامع روستای ${selectedVillage.name}` : ""}
        maxWidth="max-w-3xl"
      >
        {selectedVillage && (
          <div className="space-y-4 text-xs">
            <ProjectCoverArt sector={selectedVillage.primary_sector} villageName={selectedVillage.name} className="h-32 rounded-2xl" />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2">
              <div className="flex items-center gap-2">
                <SectorBadge sector={selectedVillage.primary_sector} />
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                  {SELECTION_STATUS_LABELS[selectedVillage.selection_status] || selectedVillage.selection_status}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {villageDossierSource === "database"
                  ? "منبع: پایگاه داده ثبت‌شده سامانه"
                  : "منبع: تحلیل هوشمند جغرافیایی و تقسیمات ۱۴۰۴"}
              </span>
            </div>

            <div className="grid gap-3 rounded-2xl bg-[var(--bg-canvas)] p-4 sm:grid-cols-2">
              <div>استان / شهرستان: <strong>{selectedVillage.province_name || "—"} / {selectedVillage.county_name || "—"}</strong></div>
              <div>کد شناسنامه: <strong className="font-mono">{selectedVillage.code}</strong></div>
              <div>امتیاز ترکیبی ارزیابی: <strong>{formatFaNumber(selectedVillage.composite_score, 1)} از ۱۰۰</strong></div>
              <div>مختصات جغرافیایی: <strong className="font-mono" dir="ltr">{selectedVillage.lat}, {selectedVillage.lng}</strong></div>
              <div>جمعیت برآوردی: <strong>{selectedVillage.population ? `${formatFaNumber(selectedVillage.population)} نفر` : "—"}</strong></div>
              <div>نیروی کار فعال: <strong>{selectedVillage.active_workforce ? `${formatFaNumber(selectedVillage.active_workforce)} نفر` : "—"}</strong></div>
              <div>وضعیت منابع آب: <strong>{WATER_STATUS_LABELS[selectedVillage.water_status || ""] || selectedVillage.water_status || "—"}</strong></div>
              <div>بخش اقتصادی غالب: <strong>{SECTOR_LABELS[selectedVillage.primary_sector] || selectedVillage.primary_sector}</strong></div>
              <div>شرکت تخصصی متولی: <strong>{selectedVillage.target_company_name || "در حال تعیین"}</strong></div>
              <div>
                مرحله چرخه‌کار:{" "}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {{
                    provincial_nominated: "معرفی‌شده توسط استان",
                    assigned_to_kamarbasteh: "در دست بررسی میدانی کمربسته",
                    general_profile_submitted: "ثبت شناسنامه عمومی",
                    company_min_approved: "تأیید حداقلیات شرکت",
                    special_profile_submitted: "تکمیل شناسنامه خاص با دانای روستا",
                    final_approved: "تأیید نهایی و آماده عملیات",
                    in_operations: "در حال عملیات و اجرای طرح",
                  }[selectedVillage.workflow_stage || ""] || "در چرخه بررسی"}
                </strong>
              </div>
              {selectedVillage.general_human_score !== null && selectedVillage.general_human_score !== undefined && (
                <div>امتیاز شناسنامه عمومی: <strong>{formatFaNumber(selectedVillage.general_human_score, 1)} از ۱۰۰</strong></div>
              )}
              {selectedVillage.public_elements_count !== null && selectedVillage.public_elements_count !== undefined && (
                <div>واحدها و مشاغل فعال معرفی‌شده: <strong>{formatFaNumber(selectedVillage.public_elements_count)} واحد</strong></div>
              )}
            </div>

            <div className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              <div className="font-extrabold text-[var(--text-primary)]">شاخص‌های ظرفیت اقتصادی، زیرساختی و آبی (از ۱۰۰)</div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  ["کشاورزی", selectedVillage.agriculture_capacity],
                  ["دامپروری", selectedVillage.livestock_capacity],
                  ["شیلات", selectedVillage.fisheries_capacity],
                  ["گردشگری", selectedVillage.tourism_capacity],
                  ["امتیاز منابع آب", selectedVillage.water_score],
                  ["زیرساخت و راه دسترسی", selectedVillage.infrastructure_score],
                  ["دسترسی به بازار", selectedVillage.market_access],
                  ["آمادگی اجتماعی", selectedVillage.social_readiness],
                ].map(([label, val]) => (
                  <div key={String(label)} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>{label}</span>
                      <strong>{val !== null && val !== undefined ? formatFaNumber(Number(val)) : "—"}</strong>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, Number(val || 0)))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
              <div className="mb-1 flex items-center gap-1.5 font-extrabold text-indigo-800 dark:text-indigo-200">
                <Sparkles className="h-4 w-4" />
                تحلیل و جمع‌بندی هوشمند ظرفیت‌های روستا
              </div>
              {villageDossierLoading ? (
                <div className="flex items-center gap-2 text-[11px] text-indigo-700 dark:text-indigo-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  در حال دریافت و تحلیل شاخص‌های جغرافیایی و اقتصادی روستا...
                </div>
              ) : (
                <p className="text-[11px] leading-6 text-indigo-900 dark:text-indigo-100">
                  {villageAiSummary || "اطلاعات پایه روستا از سامانه مرکزی و تقسیمات کشوری بارگذاری شد."}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Floating Right-Side Enhanced Project Quick Filters */}
      <div className="fixed top-1/2 right-0 z-30 -translate-y-1/2">
        {!filterDrawerOpen ? (
          <button
            type="button"
            onClick={() => setFilterDrawerOpen(true)}
            className="flex flex-col items-center gap-2 rounded-l-2xl border border-r-0 border-emerald-500/40 bg-emerald-700 px-2.5 py-3.5 text-xs font-extrabold text-white shadow-xl transition-all duration-200 hover:-translate-x-0.5 hover:bg-emerald-800"
          >
            <Filter className="h-4 w-4 text-amber-300" />
            {(statusPill || sectorFilter || selectedProvId || searchQuery.trim()) && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950">
                {formatFaNumber(
                  [statusPill, sectorFilter, selectedProvId, searchQuery.trim()].filter(Boolean).length
                )}
              </span>
            )}
            <span className="[writing-mode:vertical-rl]">فیلتر طرح‌ها</span>
          </button>
        ) : (
          <div className="w-72 max-w-[90vw] space-y-3 rounded-l-2xl border border-r-0 border-[var(--border-color)] bg-[var(--bg-surface)]/95 p-4 text-xs shadow-2xl backdrop-blur-md transition-all duration-300 ease-out animate-fade-up">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                  <Filter className="h-4 w-4" />
                  فیلتر سریع طرح‌ها
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {formatFaNumber(filteredProjects.length)} طرح
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو نام طرح، روستا یا استان..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] py-1.5 pr-8 pl-2.5 text-[11px] outline-none focus:border-emerald-500"
              />
            </div>

            {/* Province Filter */}
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-[var(--text-secondary)]">استان</div>
              <select
                value={selectedProvId}
                onChange={(e) => setSelectedProvId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] outline-none focus:border-emerald-500"
              >
                <option value="">همه استان‌های ایران</option>
                {officialProvinces.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--text-secondary)]">وضعیت اجرا</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "همه", val: "" as const },
                  { label: "تکمیل‌شده", val: "completed" as const },
                  { label: "در حال اجرا", val: "in_progress" as const },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setStatusPill(s.val)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      statusPill === s.val
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--text-secondary)]">حوزه تخصصی</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "همه", val: "" },
                  { label: "کشاورزی", val: "agriculture" },
                  { label: "دامپروری", val: "livestock" },
                  { label: "شیلات", val: "fisheries" },
                  { label: "گردشگری", val: "tourism" },
                ].map((sec) => (
                  <button
                    key={sec.label}
                    type="button"
                    onClick={() => setSectorFilter(sec.val)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      sectorFilter === sec.val
                        ? "bg-amber-400 text-slate-950 shadow-xs"
                        : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <a
                href="#public-map"
                onClick={() => setFilterDrawerOpen(false)}
                className="flex items-center justify-center gap-1 rounded-xl bg-sky-600 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-sky-700"
              >
                <Compass className="h-3.5 w-3.5" />
                روی نقشه
              </a>
              <button
                type="button"
                onClick={() => {
                  setSectorFilter("");
                  setStatusPill("");
                  setSelectedProvId("");
                  setSelectedCountyName("");
                  setSelectedDistrictId("");
                  setSelectedGeoVillageId("");
                  setSearchQuery("");
                }}
                className="rounded-xl border border-[var(--border-color)] py-1.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                بازنشانی
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom-Right Pill: AI Assistant + Contact/Support + Scroll-to-Top with % */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-center gap-2 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)]/95 p-2 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={() => setAiModalOpen(true)}
          title="دستیار هوشمند AI"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-600 text-white shadow-md transition hover:scale-105 hover:bg-teal-700"
        >
          <Bot className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setContactModalOpen(true)}
          title="تماس با ما و پشتیبانی"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)] transition hover:scale-105 hover:bg-emerald-100 dark:hover:bg-emerald-950"
        >
          <Phone className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          title="بازگشت به بالای صفحه"
          className="flex h-11 w-11 flex-col items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)] transition hover:scale-105 hover:bg-amber-100 dark:hover:bg-amber-950"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span className="text-[10px] font-black leading-none">{formatFaNumber(scrollPct)}٪</span>
        </button>
      </div>

      {/* Floating Bottom-Left Accessibility ("تنظیمات خوانایی") Widget */}
      <div className="fixed bottom-5 left-5 z-40">
        {a11yOpen && (
          <div className="mb-2.5 w-80 max-w-[90vw] space-y-4 rounded-3xl border border-slate-200 bg-white p-5 text-xs text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
              <div>
                <div className="text-sm font-black">تنظیمات خوانایی</div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  نمایش سایت را متناسب با نیاز خود تغییر دهید.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setA11yOpen(false)}
                className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold">اندازه نوشته‌ها</div>
              <div className="grid grid-cols-5 gap-1.5" dir="ltr">
                {([
                  [90, "-A"],
                  [100, "A"],
                  [112, "+A"],
                  [125, "++A"],
                  [138, "+++A"],
                ] as const).map(([sz, lbl]) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFontScale(sz)}
                    className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                      fontScale === sz
                        ? "border-teal-600 bg-teal-50 text-teal-800"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold">ضخامت نوشته‌ها</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFontBold(false)}
                  className={`rounded-xl border py-2 font-bold ${
                    !fontBold
                      ? "border-teal-600 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  معمولی
                </button>
                <button
                  type="button"
                  onClick={() => setFontBold(true)}
                  className={`rounded-xl border py-2 font-black ${
                    fontBold
                      ? "border-teal-600 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  ضخیم
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold">رنگ زمینه صفحه</div>
              <div className="flex items-center gap-2.5">
                {([
                  ["default", "linear-gradient(135deg,#ffffff 50%,#0f172a 50%)"],
                  ["white", "#ffffff"],
                  ["cream", "#fef9ec"],
                  ["ice", "#eef6ff"],
                  ["dark", "#0f172a"],
                ] as const).map(([key, bg]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setA11yBg(key);
                      if (key === "dark" && a11yText === "default") setA11yText("white");
                      if (key !== "dark" && key !== "default" && a11yText === "white") setA11yText("dark");
                    }}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      a11yBg === key ? "scale-110 border-teal-600 ring-2 ring-teal-300" : "border-slate-300"
                    }`}
                    style={{ background: bg }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold">رنگ متن</div>
              <div className="flex items-center gap-2.5">
                {([
                  ["default", "linear-gradient(135deg,#0f172a 50%,#ffffff 50%)"],
                  ["dark", "#0f172a"],
                  ["navy", "#1e3a8a"],
                  ["emerald", "#064e3b"],
                  ["white", "#f8fafc"],
                ] as const).map(([key, bg]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setA11yText(key)}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      a11yText === key ? "scale-110 border-teal-600 ring-2 ring-teal-300" : "border-slate-300"
                    }`}
                    style={{ background: bg }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="font-bold">تنظیمات بیشتر</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWideLineHeight(false)}
                  className={`rounded-xl border py-2 font-bold ${
                    !wideLineHeight
                      ? "border-teal-600 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  فاصله عادی خطوط
                </button>
                <button
                  type="button"
                  onClick={() => setWideLineHeight(true)}
                  className={`rounded-xl border py-2 font-bold ${
                    wideLineHeight
                      ? "border-teal-600 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  خطوط بازتر
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHighlightLinks(false)}
                  className={`rounded-xl border py-2 font-bold ${
                    !highlightLinks
                      ? "border-teal-600 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  لینک‌های عادی
                </button>
                <button
                  type="button"
                  onClick={() => setHighlightLinks(true)}
                  className={`rounded-xl border py-2 font-bold ${
                    highlightLinks
                      ? "border-teal-600 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  لینک‌های مشخص
                </button>
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setA11yOpen((v) => !v)}
          title="تنظیمات دسترس‌پذیری (Accessibility)"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0d4a63] text-white shadow-xl transition hover:scale-105 hover:bg-[#0a3a4e]"
        >
          <Accessibility className="h-6 w-6" />
        </button>
      </div>

      {/* Auth Popup Modal (Login / SMS OTP / Extended SMS-Verified Register) */}
      <Modal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="ورود و عضویت در سامانه طرح هزار روستا"
        subtitle="ورود با رمز عبور، کد پیامکی ۶ رقمی یا ثبت‌نام با تایید پیامکی"
        maxWidth="max-w-lg"
      >
        <PublicAuthForm
          onSuccess={(pubOnly) => {
            setAuthModalOpen(false);
            if (pubOnly) {
              setProfileModalOpen(true);
            } else {
              router.push("/dashboard");
            }
          }}
        />
      </Modal>

      {/* Citizen Profile & My Tickets Modal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title={user ? `پروفایل کاربری: ${user.name}` : "پروفایل کاربری"}
        subtitle="مشخصات ثبت‌شده و پیگیری تیکت‌های پشتیبانی شما"
        maxWidth="max-w-2xl"
      >
        {user && (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-2">
              <div>نام و نام خانوادگی: <strong>{user.name}</strong></div>
              <div>نام کاربری: <strong className="font-mono">{user.username}</strong></div>
              <div>شماره موبایل: <strong className="font-mono" dir="ltr">{user.phone || "—"}</strong></div>
              <div>کد ملی: <strong className="font-mono" dir="ltr">{user.national_id || "—"}</strong></div>
              <div>تحصیلات: <strong>{user.education || "—"}</strong></div>
              <div>
                محل سکونت:{" "}
                <strong>
                  {[user.province_name, user.county_name, user.village_name].filter(Boolean).join(" / ") || "—"}
                </strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-extrabold">
                <TicketIcon className="h-4 w-4 text-emerald-600" />
                تیکت‌های پشتیبانی من
              </div>
              {ticketsLoading ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                </div>
              ) : myTickets.length === 0 ? (
                <p className="rounded-xl bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--text-secondary)]">
                  تاکنون تیکتی ثبت نکرده‌اید.
                </p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto pl-1">
                  {myTickets.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div>
                        <div className="font-bold">
                          #{formatFaNumber(t.id)} — {t.subject}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          ثبت: {formatFaDate(t.created_at)}
                        </div>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={handleCreateCitizenTicket}
              className="space-y-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4"
            >
              <div className="font-extrabold">ثبت تیکت جدید (با ارسال کد رهگیری پیامکی)</div>
              {ticketFeedback && <AlertBox variant="success">{ticketFeedback}</AlertBox>}
              <input
                type="text"
                required
                value={newTicketSubject}
                onChange={(e) => setNewTicketSubject(e.target.value)}
                placeholder="موضوع تیکت..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2"
              />
              <textarea
                rows={2}
                required
                value={newTicketDesc}
                onChange={(e) => setNewTicketDesc(e.target.value)}
                placeholder="شرح درخواست یا سوال شما..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2"
              />
              <button
                type="submit"
                disabled={creatingTicket}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {creatingTicket ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                ثبت تیکت پشتیبانی
              </button>
            </form>
          </div>
        )}
      </Modal>

      {/* AI Assistant Popup Modal */}
      <Modal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        title="دستیار هوشمند عمومی طرح هزار روستا"
        subtitle="پاسخگویی بر اساس اطلاعات منتشرشده عمومی با ذکر منبع"
      >
        <form onSubmit={handlePublicAiAsk} className="space-y-3 text-xs">
          <textarea
            rows={3}
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            placeholder="مثلاً: طرح هزار روستا در چه حوزه‌هایی فعالیت دارد؟"
            className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={aiLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
            پرسش از دستیار هوشمند
          </button>
          {aiError && <AlertBox variant="error">{aiError}</AlertBox>}
          {aiResult && (
            <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/30">
              <p className="leading-6 text-[var(--text-primary)]">{aiResult.answer}</p>
              <div className="text-[10px] text-[var(--text-secondary)]">
                اطمینان تحلیل: {formatFaNumber(Math.round((aiResult.confidence || 0) * 100))}٪
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* Contact Us & Support Popup Modal */}
      <Modal
        open={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        title="تماس با ما و پشتیبانی سامانه طرح هزار روستا"
        subtitle="ارسال پیام، پیشنهاد یا پیگیری کد رهگیری مردمی"
      >
        <div className="space-y-4 text-xs">
          <div className="grid gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5 sm:grid-cols-2">
            <div>مرکز تماس مردمی: <strong dir="ltr">021-88001000</strong></div>
            <div>پست الکترونیک: <strong dir="ltr">support@hezarroosta.ir</strong></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="#citizen-voice"
              onClick={() => setContactModalOpen(false)}
              className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-center font-bold text-white hover:bg-emerald-700"
            >
              رفتن به فرم ثبت پیشنهاد و پیگیری کد رهگیری
            </a>
            <button
              type="button"
              onClick={() => {
                setContactModalOpen(false);
                if (user) {
                  setProfileModalOpen(true);
                } else {
                  setAuthModalOpen(true);
                }
              }}
              className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-2.5 font-bold hover:bg-[var(--bg-subtle)]"
            >
              {user ? "ثبت و مشاهده تیکت‌های من" : "ورود / ثبت‌نام برای تیکت پشتیبانی"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
