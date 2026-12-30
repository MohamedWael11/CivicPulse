"use client";

import React, { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMapInstance } from "leaflet";
import { STATUS_MARKER_HEX, STATUS_LABELS, type ReportStatus } from "@/lib/constants";

export interface MapReportPoint {
  id: string;
  trackingCode: string;
  title: string;
  status: string;
  severity: string;
  category: string;
  priorityScore: number;
  latitude: number;
  longitude: number;
  address: string;
}

export interface MapHotspot {
  id: string;
  centerLat: number;
  centerLng: number;
  count: number;
  dominantCategory: string;
  neighborhood: string;
}

interface LeafletMapProps {
  reports: MapReportPoint[];
  hotspots?: MapHotspot[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
}

export default function LeafletMap({
  reports,
  hotspots = [],
  center = [40.7128, -74.006],
  zoom = 14,
  heightClass = "h-[460px]",
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // 1. Initialize Leaflet map instance ONCE per mount
  useEffect(() => {
    let active = true;

    async function init() {
      const L = (await import("leaflet")).default;
      if (!active || !containerRef.current) return;

      // Guard against React StrictMode / Fast Refresh leftover leaflet_id
      const el = containerRef.current as HTMLDivElement & { _leaflet_id?: number };
      if (el._leaflet_id) {
        return;
      }

      const map = L.map(el, {
        center,
        zoom,
        scrollWheelZoom: true,
        zoomAnimation: false,
        fadeAnimation: false,
        markerZoomAnimation: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const layerGroup = L.layerGroup().addTo(map);

      leafletRef.current = L;
      mapRef.current = map;
      layerRef.current = layerGroup;
      setMapReady(true);
    }

    init();

    return () => {
      active = false;
      setMapReady(false);
      const map = mapRef.current;
      if (map) {
        try {
          map.stop();
          map.off();
          map.remove();
        } catch {
          // Ignore errors if DOM node was already detached
        }
      }
      mapRef.current = null;
      layerRef.current = null;
    };
    // Intentionally initialize once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Update markers & hotspots cleanly inside the LayerGroup without recreating the map
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    const L = leafletRef.current;
    if (!mapReady || !map || !layer || !L) return;

    layer.clearLayers();

    // Hotspot circles underneath markers
    for (const h of hotspots) {
      L.circle([h.centerLat, h.centerLng], {
        radius: 180 + h.count * 45,
        color: "#e11d48",
        fillColor: "#f43f5e",
        fillOpacity: 0.14,
        weight: 1.5,
        dashArray: "4 4",
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;font-size:12px;">
            <strong>Hotspot: ${h.neighborhood}</strong><br/>
            ${h.count} active reports · Dominant: ${h.dominantCategory.replace("_", " ")}
          </div>`
        )
        .addTo(layer);
    }

    const bounds: [number, number][] = [];

    for (const r of reports) {
      if (!Number.isFinite(r.latitude) || !Number.isFinite(r.longitude)) continue;

      const color = STATUS_MARKER_HEX[r.status as ReportStatus] ?? "#4f46e5";
      const icon = L.divIcon({
        className: "cp-marker",
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const safeTitle = r.title.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const safeAddr = r.address.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const statusLabel = STATUS_LABELS[r.status as ReportStatus] ?? r.status;

      L.marker([r.latitude, r.longitude], { icon })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;min-width:210px;line-height:1.4;">
            <div style="font-size:11px;font-weight:700;color:#4f46e5;margin-bottom:2px;">${r.trackingCode} · P${r.priorityScore}</div>
            <div style="font-size:13px;font-weight:600;color:#0f172a;margin-bottom:4px;">${safeTitle}</div>
            <div style="font-size:11px;color:#475569;margin-bottom:6px;">${safeAddr}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span style="font-size:11px;font-weight:600;color:${color};">${statusLabel}</span>
              <a href="/reports/${r.id}" style="font-size:11px;font-weight:600;color:#4f46e5;text-decoration:none;">View details →</a>
            </div>
          </div>`
        )
        .addTo(layer);

      bounds.push([r.latitude, r.longitude]);
    }

    try {
      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: false });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 15, { animate: false });
      } else {
        map.setView(center, zoom, { animate: false });
      }
    } catch {
      // Ignore if map was torn down concurrently
    }
  }, [mapReady, reports, hotspots, center, zoom]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl border border-slate-200 overflow-hidden bg-slate-100`}
      aria-label="Interactive infrastructure issue map"
    />
  );
}
