"use client";

import React, { useEffect, useRef } from "react";
import type { Map as LeafletMapInstance, Marker } from "leaflet";

interface LocationPickerProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
}

export default function LocationPicker({
  latitude,
  longitude,
  onChange,
}: LocationPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let active = true;
    async function init() {
      const L = (await import("leaflet")).default;
      if (!active || !containerRef.current || mapRef.current) return;

      const el = containerRef.current as HTMLDivElement & { _leaflet_id?: number };
      if (el._leaflet_id) return;

      const map = L.map(el, {
        center: [latitude, longitude],
        zoom: 14,
        zoomAnimation: false,
        fadeAnimation: false,
        markerZoomAnimation: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const icon = L.divIcon({
        className: "cp-pin",
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#4f46e5;border:3px solid #fff;box-shadow:0 3px 10px rgba(79,70,229,0.5);"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = L.marker([latitude, longitude], { icon, draggable: true }).addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onChangeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });

      map.on("click", (e) => {
        marker.setLatLng(e.latlng);
        onChangeRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      });

      mapRef.current = map;
      markerRef.current = marker;
    }

    init();

    return () => {
      active = false;
      const map = mapRef.current;
      if (map) {
        try {
          map.stop();
          map.off();
          map.remove();
        } catch {
          // Ignore teardown race
        }
      }
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      const current = markerRef.current.getLatLng();
      if (
        Math.abs(current.lat - latitude) > 0.0001 ||
        Math.abs(current.lng - longitude) > 0.0001
      ) {
        markerRef.current.setLatLng([latitude, longitude]);
        mapRef.current.setView([latitude, longitude], mapRef.current.getZoom(), {
          animate: false,
        });
      }
    }
  }, [latitude, longitude]);

  return (
    <div
      ref={containerRef}
      className="w-full h-64 rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
      aria-label="Click or drag pin to select issue location"
    />
  );
}
