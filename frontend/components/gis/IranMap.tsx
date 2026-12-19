"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Maximize2, Minimize2, RotateCcw } from "lucide-react";
import { GeoFeature, GeoZoneFeature } from "@/lib/types";
import {
  formatFaNumber,
  formatRial,
  PROJECT_STATUS_LABELS,
  SECTOR_COLORS,
  SECTOR_LABELS,
  SELECTION_STATUS_LABELS,
  WATER_STATUS_LABELS,
} from "@/lib/persian";

const COMPANY_COLORS = ["#059669", "#d97706", "#0284c7", "#7c3aed", "#db2777"];

export type MapStyleMode = "osm" | "satellite" | "topo";

const IRAN_BOUNDS = L.latLngBounds([25.0, 44.0], [39.8, 63.3]);

const TILE_LAYERS: Record<MapStyleMode, { url: string; attribution: string; label: string }> = {
  osm: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
    label: "نقشه",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri Satellite",
    label: "ماهواره‌ای",
  },
  topo: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenTopoMap",
    label: "توپوگرافی",
  },
};

export interface HeatmapPoint {
  province_id?: number;
  province_name: string;
  lat: number;
  lng: number;
  count: number;
  active_count?: number;
  intensity: number; // 0..1
}

export interface IranMapProps {
  features: GeoFeature[];
  zones?: GeoZoneFeature[];
  heightClass?: string;
  showVillages?: boolean;
  showActiveProjects?: boolean;
  showCompletedProjects?: boolean;
  showZones?: boolean;
  heatmapMode?: boolean;
  projectHeatmap?: HeatmapPoint[];
  ticketHeatmap?: HeatmapPoint[];
  colorByCompany?: boolean;
  mapStyle?: MapStyleMode;
  focusFeatureId?: string | null;
  flyToCoords?: { lat: number; lng: number; zoom?: number } | null;
  onSelectFeature?: (feature: GeoFeature) => void;
  onSelectZone?: (zone: GeoZoneFeature) => void;
  onResetView?: () => void;
}

export default function IranMap({
  features,
  zones = [],
  heightClass = "h-[460px]",
  showVillages = true,
  showActiveProjects = true,
  showCompletedProjects = true,
  showZones = true,
  heatmapMode = false,
  projectHeatmap = [],
  ticketHeatmap = [],
  colorByCompany = false,
  mapStyle = "osm",
  focusFeatureId = null,
  flyToCoords = null,
  onSelectFeature,
  onSelectZone,
  onResetView,
}: IranMapProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localStyle, setLocalStyle] = useState<MapStyleMode | null>(null);
  const [thermalLayer, setThermalLayer] = useState<"none" | "projects" | "tickets">("none");
  const [localShowZones, setLocalShowZones] = useState<boolean>(showZones);
  const activeStyle: MapStyleMode = localStyle ?? mapStyle;
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const zoneGroupRef = useRef<L.LayerGroup | null>(null);
  const thermalGroupRef = useRef<L.LayerGroup | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, { layer: L.Layer; lat: number; lng: number }>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [32.4279, 53.688],
      zoom: 5,
      minZoom: 4,
      maxZoom: 16,
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    L.control.zoom({ position: "bottomleft" }).addTo(map);
    L.control.attribution({ position: "bottomright", prefix: false }).addTo(map);
    map.fitBounds(IRAN_BOUNDS, { padding: [16, 16], animate: false });

    const tile = L.tileLayer(TILE_LAYERS.osm.url, {
      attribution: TILE_LAYERS.osm.attribution,
      maxZoom: 18,
      keepBuffer: 6,
      updateWhenIdle: false,
      updateWhenZooming: true,
    }).addTo(map);

    const zoneGroup = L.layerGroup().addTo(map);
    const thermalGroup = L.layerGroup().addTo(map);
    const group = L.layerGroup().addTo(map);
    const markerMap = markerMapRef.current;

    mapRef.current = map;
    tileLayerRef.current = tile;
    zoneGroupRef.current = zoneGroup;
    thermalGroupRef.current = thermalGroup;
    layerGroupRef.current = group;

    return () => {
      try {
        map.stop();
        zoneGroup.clearLayers();
        thermalGroup.clearLayers();
        group.clearLayers();
        map.remove();
      } catch {
        // Ignore teardown race during fast route transitions
      }
      mapRef.current = null;
      tileLayerRef.current = null;
      zoneGroupRef.current = null;
      thermalGroupRef.current = null;
      layerGroupRef.current = null;
      markerMap.clear();
    };
  }, []);

  // Render Thermal Heatmap Circle Layers (Red -> Orange -> Yellow -> Blue)
  useEffect(() => {
    const group = thermalGroupRef.current;
    if (!group || !mapRef.current) return;
    group.clearLayers();
    if (thermalLayer === "none") return;

    const points = thermalLayer === "projects" ? projectHeatmap : ticketHeatmap;
    const getHeatColor = (intensity: number) => {
      if (intensity >= 0.8) return "#ef4444"; // Red (highest)
      if (intensity >= 0.55) return "#f97316"; // Orange
      if (intensity >= 0.32) return "#eab308"; // Yellow
      return "#2563eb"; // Blue (lowest)
    };

    points.forEach((pt) => {
      if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) return;
      const color = getHeatColor(pt.intensity);
      const baseRadius = 55000 + pt.intensity * 115000;

      // Outer halo
      L.circle([pt.lat, pt.lng], {
        radius: baseRadius * 1.45,
        color: "transparent",
        fillColor: color,
        fillOpacity: 0.16,
      }).addTo(group);

      // Core circle with tooltip
      const label =
        thermalLayer === "projects"
          ? `استان ${pt.province_name}: ${formatFaNumber(pt.count)} طرح (${formatFaNumber(pt.active_count ?? 0)} فعال)`
          : `استان ${pt.province_name}: ${formatFaNumber(pt.count)} گزارش و تیکت مردمی`;

      L.circle([pt.lat, pt.lng], {
        radius: baseRadius,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.36,
      })
        .bindTooltip(`<div dir="rtl" style="font-weight:700;font-size:11px;">${label}</div>`, { sticky: true })
        .addTo(group);
    });
  }, [thermalLayer, projectHeatmap, ticketHeatmap]);

  // Keep internal activeStyle in sync not needed; switch tile style without recreating map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !containerRef.current?.isConnected) return;
    const cfg = TILE_LAYERS[activeStyle] || TILE_LAYERS.osm;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextTile = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 18,
      keepBuffer: 6,
      updateWhenIdle: false,
      updateWhenZooming: true,
    }).addTo(map);
    nextTile.bringToBack();
    tileLayerRef.current = nextTile;
  }, [activeStyle]);

  // Render Province Regional Polygons
  useEffect(() => {
    const map = mapRef.current;
    const zoneGroup = zoneGroupRef.current;
    if (!map || !zoneGroup || !containerRef.current?.isConnected) return;

    zoneGroup.clearLayers();
    if (!localShowZones || zones.length === 0) return;

    zones.forEach((z) => {
      const ring = z.geometry?.coordinates?.[0];
      if (!ring || ring.length < 3) return;
      const latLngs: L.LatLngExpression[] = ring.map(([lng, lat]) => [lat, lng]);
      const pCount = z.properties.projects_count || 0;
      const fillColor = pCount >= 2 ? "#0284c7" : pCount === 1 ? "#059669" : "#64748b";

      const poly = L.polygon(latLngs, {
        color: fillColor,
        weight: 1.5,
        opacity: 0.55,
        fillColor,
        fillOpacity: pCount > 0 ? 0.14 : 0.06,
        dashArray: "5 5",
      });

      poly.bindTooltip(
        `<div style="font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;text-align:right;">
          <div style="font-weight:800;font-size:12px;">منطقه استان ${z.properties.province_name}</div>
          <div style="font-size:11px;color:#475569;">روستاها: ${formatFaNumber(z.properties.villages_count)} • طرح‌ها: ${formatFaNumber(z.properties.projects_count)} • میانگین پیشرفت: ${formatFaNumber(z.properties.avg_progress_pct, 1)}٪</div>
        </div>`,
        { sticky: true }
      );

      poly.on("mouseover", () => {
        poly.setStyle({ fillOpacity: 0.28, weight: 2.5 });
      });
      poly.on("mouseout", () => {
        poly.setStyle({ fillOpacity: pCount > 0 ? 0.14 : 0.06, weight: 1.5 });
      });
      if (onSelectZone) {
        poly.on("click", () => onSelectZone(z));
      }

      poly.addTo(zoneGroup);
    });
  }, [zones, localShowZones, onSelectZone]);

  // Render Village & Project Markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !containerRef.current?.isConnected) return;

    try {
      map.stop();
    } catch {
      // ignore
    }
    group.clearLayers();
    markerMapRef.current.clear();

    const boundsPoints: L.LatLngExpression[] = [];

    features.forEach((feature) => {
      const [lng, lat] = feature.geometry.coordinates;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const props = feature.properties;
      const isVillage = props.layer === "village";
      const isCompleted = props.status === "completed";
      const isInProgress = props.status === "in_progress";
      const featureKey = feature.id || `${props.layer}-${props.entity_id || props.id}`;
      const isFocused = focusFeatureId !== null && focusFeatureId === featureKey;

      if (isVillage && !showVillages) return;
      if (!isVillage && isCompleted && !showCompletedProjects) return;
      if (!isVillage && !isCompleted && !showActiveProjects) return;

      const renderLat = isVillage ? lat : lat + 0.045;
      const renderLng = isVillage ? lng : lng + 0.045;

      const sectorKey = (isVillage ? props.primary_sector : props.sector) || "agriculture";
      const companyIdx = props.company_id ? props.company_id % COMPANY_COLORS.length : 0;

      const fillColor = isVillage
        ? "#0f766e"
        : colorByCompany
        ? COMPANY_COLORS[companyIdx]
        : isCompleted
        ? "#10b981"
        : SECTOR_COLORS[sectorKey] || "#0284c7";

      let marker: L.Layer;

      if (heatmapMode) {
        const radius = isVillage
          ? Math.max(10, Math.min(26, ((props.composite_score || 50) / 100) * 26))
          : Math.max(12, Math.min(30, ((props.progress_pct || 25) / 100) * 30));
        marker = L.circleMarker([renderLat, renderLng], {
          radius,
          color: isFocused ? "#f43f5e" : isVillage ? "#ffffff" : "#0f172a",
          weight: isFocused ? 3 : 1.5,
          fillColor,
          fillOpacity: 0.48,
        });
      } else {
        const size = isFocused ? 22 : isVillage ? 14 : 18;
        const shouldPulse = isFocused || isInProgress;
        const iconHtml = `
          <div class="hr-map-marker-wrap" style="width:${size}px;height:${size}px;">
            ${
              shouldPulse
                ? `<span class="hr-map-pulse" style="background:${isFocused ? "#f43f5e" : fillColor};"></span>`
                : ""
            }
            <span class="hr-map-core" style="width:${size}px;height:${size}px;background:${fillColor};${
          isFocused ? "border:3px solid #fef08a;" : ""
        }"></span>
          </div>
        `;
        const divIcon = L.divIcon({
          className: "",
          html: iconHtml,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        marker = L.marker([renderLat, renderLng], { icon: divIcon });
      }

      const title = isVillage ? props.name : props.title;
      const subtitle = isVillage
        ? `${props.province_name || ""} • ${SECTOR_LABELS[sectorKey] || sectorKey}`
        : `${props.company_name || ""} • ${props.village_name || ""}`;

      const rows: string[] = [];
      if (isVillage) {
        if (props.composite_score !== undefined) {
          rows.push(`<div>امتیاز ترکیبی: <strong>${formatFaNumber(props.composite_score, 1)}</strong></div>`);
        }
        if (props.selection_status) {
          rows.push(
            `<div>وضعیت انتخاب: <strong>${
              SELECTION_STATUS_LABELS[props.selection_status] || props.selection_status
            }</strong></div>`
          );
        }
        if (props.population !== undefined) {
          rows.push(`<div>جمعیت: <strong>${formatFaNumber(props.population)} نفر</strong></div>`);
        }
        if (props.water_status) {
          rows.push(
            `<div>وضعیت آب: <strong>${WATER_STATUS_LABELS[props.water_status] || props.water_status}</strong></div>`
          );
        }
        if (Array.isArray(props.involved_companies) && props.involved_companies.length > 0) {
          rows.push(
            `<div>شرکت‌های دخیل و فعال: <strong>${props.involved_companies.join("، ")}</strong></div>`
          );
        }
      } else {
        if (props.status) {
          rows.push(
            `<div>وضعیت پروژه: <strong>${PROJECT_STATUS_LABELS[props.status] || props.status}</strong></div>`
          );
        }
        if (props.progress_pct !== undefined) {
          rows.push(`<div>پیشرفت فیزیکی: <strong>${formatFaNumber(props.progress_pct, 1)}٪</strong></div>`);
        }
        if (props.budget_rial !== undefined) {
          rows.push(`<div>بودجه مصوب: <strong>${formatRial(props.budget_rial)}</strong></div>`);
        }
      }

      const demoTag = props.is_demo
        ? `<span style="display:inline-block;margin-top:6px;padding:2px 6px;border-radius:6px;background:#fef3c7;color:#92400e;font-size:10px;font-weight:700;">داده آزمایشی (Demo)</span>`
        : "";

      marker.bindPopup(
        `<div style="min-width:210px;font-family:Vazirmatn,Tahoma,sans-serif;">
          <div style="font-size:11px;color:#64748b;">${isVillage ? "شناسنامه روستا" : "پروژه اقتصادی"} (${
            props.code || ""
          })</div>
          <div style="font-weight:800;font-size:13px;margin:2px 0;color:#0f172a;">${title || "—"}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:6px;">${subtitle}</div>
          <div style="font-size:12px;line-height:1.7;color:#1e293b;">${rows.join("")}</div>
          ${demoTag}
        </div>`
      );

      marker.on("click", () => {
        try {
          if (containerRef.current?.isConnected) {
            map.flyTo([renderLat, renderLng], Math.max(map.getZoom(), 7), { duration: 0.75 });
          }
        } catch {
          // ignore
        }
        if (onSelectFeature) {
          onSelectFeature(feature);
        }
      });

      marker.addTo(group);
      markerMapRef.current.set(featureKey, { layer: marker, lat: renderLat, lng: renderLng });
      boundsPoints.push([renderLat, renderLng]);
    });

    if (!focusFeatureId && !flyToCoords && boundsPoints.length > 0 && containerRef.current?.isConnected) {
      const bounds = L.latLngBounds(boundsPoints);
      if (bounds.isValid()) {
        try {
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 7, animate: false });
        } catch {
          // ignore
        }
      }
    }
  }, [
    features,
    showVillages,
    showActiveProjects,
    showCompletedProjects,
    heatmapMode,
    colorByCompany,
    focusFeatureId,
    flyToCoords,
    onSelectFeature,
  ]);

  // Smooth flyTo when external card/list selects a feature
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusFeatureId || !containerRef.current?.isConnected) return;
    const entry = markerMapRef.current.get(focusFeatureId);
    if (!entry) return;
    try {
      map.flyTo([entry.lat, entry.lng], 8, { duration: 0.85 });
      if ("openPopup" in entry.layer && typeof entry.layer.openPopup === "function") {
        entry.layer.openPopup();
      }
    } catch {
      // ignore
    }
  }, [focusFeatureId]);

  // Smooth flyTo when external coordinate (Province / County / Village) changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToCoords || !containerRef.current?.isConnected) return;
    if (!Number.isFinite(flyToCoords.lat) || !Number.isFinite(flyToCoords.lng)) return;
    try {
      map.flyTo([flyToCoords.lat, flyToCoords.lng], flyToCoords.zoom ?? 7, { duration: 0.9 });
    } catch {
      // ignore
    }
  }, [flyToCoords]);

  // Auto-sync Leaflet size & tiles whenever the container resizes (fullscreen, sidebar, window)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const map = mapRef.current;
      if (!map || !el.isConnected) return;
      try {
        map.invalidateSize({ animate: false, pan: false });
        tileLayerRef.current?.redraw();
      } catch {
        // ignore
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Lock body scroll & handle Escape in fullscreen, then refresh Leaflet size + tiles
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    if (isFullscreen) {
      document.body.style.overflow = "hidden";
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const map = mapRef.current;
    const cfg = TILE_LAYERS[activeStyle] || TILE_LAYERS.osm;
    const refreshMap = () => {
      if (!map || !containerRef.current?.isConnected) return;
      try {
        map.invalidateSize({ animate: false, pan: false });
        if (tileLayerRef.current) {
          map.removeLayer(tileLayerRef.current);
        }
        const fresh = L.tileLayer(cfg.url, {
          attribution: cfg.attribution,
          maxZoom: 18,
          keepBuffer: 6,
          updateWhenIdle: false,
          updateWhenZooming: true,
        }).addTo(map);
        fresh.bringToBack();
        tileLayerRef.current = fresh;
        map.fitBounds(IRAN_BOUNDS, { padding: [24, 24], animate: false });
      } catch {
        // ignore
      }
    };

    const t1 = window.setTimeout(refreshMap, 80);
    const t2 = window.setTimeout(() => {
      try {
        map?.invalidateSize({ animate: false, pan: false });
      } catch {
        // ignore
      }
    }, 320);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isFullscreen, activeStyle]);

  function toggleFullscreen() {
    setIsFullscreen((v) => !v);
  }

  function handleInternalReset() {
    const map = mapRef.current;
    if (map && containerRef.current?.isConnected) {
      try {
        map.closePopup();
        map.fitBounds(IRAN_BOUNDS, { padding: [16, 16], animate: true });
      } catch {
        // ignore
      }
    }
    if (onResetView) {
      onResetView();
    }
  }

  return (
    <div
      ref={wrapperRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] h-screen w-screen bg-slate-100 dark:bg-slate-900"
          : "relative isolate z-0 overflow-hidden rounded-2xl border border-[var(--border-color)] bg-slate-100 shadow-inner dark:bg-slate-900"
      }
    >
      <div
        ref={containerRef}
        className={isFullscreen ? "h-full w-full" : `w-full ${heightClass}`}
        style={isFullscreen ? { width: "100vw", height: "100vh" } : undefined}
      />

      {/* Top-Right Map Style & Thermal Heatmap Switcher */}
      <div className="absolute top-3 right-3 z-[450] flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-0.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]/95 p-0.5 text-[10px] font-bold shadow-md backdrop-blur-md">
          {(["osm", "satellite", "topo"] as MapStyleMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setLocalStyle(mode)}
              className={`rounded-lg px-2.5 py-1 transition ${
                activeStyle === mode
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              }`}
            >
              {TILE_LAYERS[mode].label}
            </button>
          ))}
        </div>

        {(projectHeatmap.length > 0 || ticketHeatmap.length > 0) && (
          <div className="flex items-center gap-0.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]/95 p-0.5 text-[10px] font-bold shadow-md backdrop-blur-md">
            <button
              type="button"
              onClick={() => setThermalLayer("none")}
              className={`rounded-lg px-2 py-1 transition ${
                thermalLayer === "none" ? "bg-slate-800 text-white" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              عادی
            </button>
            <button
              type="button"
              onClick={() => setThermalLayer("projects")}
              className={`rounded-lg px-2 py-1 transition ${
                thermalLayer === "projects" ? "bg-rose-600 text-white" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              حرارتی طرح‌ها
            </button>
            <button
              type="button"
              onClick={() => setThermalLayer("tickets")}
              className={`rounded-lg px-2 py-1 transition ${
                thermalLayer === "tickets" ? "bg-amber-600 text-white" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              حرارتی تیکت‌ها
            </button>
          </div>
        )}

        {zones.length > 0 && (
          <button
            type="button"
            onClick={() => setLocalShowZones((v) => !v)}
            className={`rounded-xl border px-2.5 py-1.5 text-[10px] font-bold shadow-md backdrop-blur-md transition ${
              localShowZones
                ? "border-teal-600 bg-teal-600 text-white"
                : "border-[var(--border-color)] bg-[var(--bg-surface)]/95 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
            title={localShowZones ? "مخفی کردن خطوط پهنه‌بندی استان‌ها" : "نمایش پهنه‌بندی استان‌ها"}
          >
            {localShowZones ? "حذف پهنه‌بندی" : "نمایش پهنه‌بندی"}
          </button>
        )}
      </div>

      {/* Top-Left Action Controls (No overlap with zoom control at bottomleft) */}
      <div className="absolute top-3 left-3 z-[450] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] shadow-md backdrop-blur-md transition hover:bg-sky-50 hover:text-sky-700"
          title={isFullscreen ? "خروج از حالت تمام‌صفحه" : "نمایش تمام‌صفحه نقشه"}
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {isFullscreen ? "خروج" : "تمام‌صفحه"}
        </button>
        <button
          type="button"
          onClick={handleInternalReset}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] shadow-md backdrop-blur-md transition hover:bg-emerald-50 hover:text-emerald-700"
          title="بازنشانی نمای نقشه به کل ایران"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          بازنشانی
        </button>
      </div>

      {/* Compact Clean Legend (Raised above bottom-right attribution; explicit dark text for dark parent containers) */}
      <div className="pointer-events-none absolute bottom-8 right-3 z-[450] flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[10px] font-bold text-slate-800 shadow-md backdrop-blur-md">
        {thermalLayer !== "none" ? (
          <>
            <span className="font-bold text-[var(--text-primary)]">
              {thermalLayer === "projects" ? "شدت تراکم طرح‌ها:" : "شدت تیکت و گزارش مردمی:"}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> بیشترین
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> زیاد
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" /> متوسط
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> کمترین
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#0f766e]" /> روستا
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-600" /> کشاورزی
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-600" /> دامپروری
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 animate-pulse rounded-full bg-sky-600" /> شیلات
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-violet-600" /> گردشگری
            </span>
          </>
        )}
      </div>
    </div>
  );
}
