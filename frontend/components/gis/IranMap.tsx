"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { GeoFeature } from "@/lib/types";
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

export interface IranMapProps {
  features: GeoFeature[];
  heightClass?: string;
  showVillages?: boolean;
  showActiveProjects?: boolean;
  showCompletedProjects?: boolean;
  heatmapMode?: boolean;
  colorByCompany?: boolean;
  onSelectFeature?: (feature: GeoFeature) => void;
}

export default function IranMap({
  features,
  heightClass = "h-[460px]",
  showVillages = true,
  showActiveProjects = true,
  showCompletedProjects = true,
  heatmapMode = false,
  colorByCompany = false,
  onSelectFeature,
}: IranMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [32.4279, 53.688],
      zoom: 5,
      minZoom: 4,
      maxZoom: 15,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      try {
        map.stop();
        group.clearLayers();
        map.remove();
      } catch {
        // Ignore teardown race during fast route transitions
      }
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !containerRef.current?.isConnected) return;

    try {
      map.stop();
    } catch {
      // ignore if map is not animating
    }
    group.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [];

    features.forEach((feature) => {
      const [lng, lat] = feature.geometry.coordinates;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const props = feature.properties;
      const isVillage = props.layer === "village";
      const isCompleted = props.status === "completed";

      if (isVillage && !showVillages) return;
      if (!isVillage && isCompleted && !showCompletedProjects) return;
      if (!isVillage && !isCompleted && !showActiveProjects) return;

      // Slight deterministic offset for projects so they don't completely overlap their host village marker
      const renderLat = isVillage ? lat : lat + 0.04;
      const renderLng = isVillage ? lng : lng + 0.04;

      const sectorKey = (isVillage ? props.primary_sector : props.sector) || "agriculture";
      const companyIdx = props.company_id ? props.company_id % COMPANY_COLORS.length : 0;

      const fillColor = isVillage
        ? "#0f766e"
        : colorByCompany
        ? COMPANY_COLORS[companyIdx]
        : isCompleted
        ? "#10b981"
        : SECTOR_COLORS[sectorKey] || "#0284c7";

      const radius = heatmapMode
        ? isVillage
          ? Math.max(10, Math.min(26, ((props.composite_score || 50) / 100) * 26))
          : Math.max(10, Math.min(28, ((props.progress_pct || 25) / 100) * 28))
        : isVillage
        ? 7
        : 9;

      const marker = L.circleMarker([renderLat, renderLng], {
        radius,
        color: isVillage ? "#ffffff" : "#0f172a",
        weight: isVillage ? 2 : 1.5,
        fillColor,
        fillOpacity: heatmapMode ? 0.45 : 0.88,
      });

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
        `<div style="min-width:200px;font-family:Vazirmatn,Tahoma,sans-serif;">
          <div style="font-size:11px;color:#64748b;">${isVillage ? "شناسنامه روستا" : "پروژه اقتصادی"} (${
            props.code || ""
          })</div>
          <div style="font-weight:800;font-size:13px;margin:2px 0;color:#0f172a;">${title || "—"}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:6px;">${subtitle}</div>
          <div style="font-size:12px;line-height:1.7;color:#1e293b;">${rows.join("")}</div>
          ${demoTag}
        </div>`
      );

      if (onSelectFeature) {
        marker.on("click", () => onSelectFeature(feature));
      }

      marker.addTo(group);
      boundsPoints.push([renderLat, renderLng]);
    });

    if (boundsPoints.length > 0 && containerRef.current?.isConnected) {
      const bounds = L.latLngBounds(boundsPoints);
      if (bounds.isValid()) {
        try {
          map.fitBounds(bounds, { padding: [32, 32], maxZoom: 7, animate: false });
        } catch {
          // Ignore fitBounds if container size is zero during layout transition
        }
      }
    }
  }, [features, showVillages, showActiveProjects, showCompletedProjects, heatmapMode, colorByCompany, onSelectFeature]);

  return (
    <div className="relative isolate z-0 overflow-hidden rounded-2xl border border-[var(--border-color)] bg-slate-100 dark:bg-slate-900">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="pointer-events-none absolute bottom-3 right-3 z-[450] flex flex-wrap gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]/95 px-3 py-2 text-[11px] shadow-md backdrop-blur-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0f766e]" /> روستا
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> کشاورزی / تکمیل‌شده
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> دامپروری
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-600" /> شیلات
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-600" /> گردشگری
        </span>
      </div>
    </div>
  );
}
