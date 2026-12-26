"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type { ScanLog } from "@/lib/types";

const DEFAULT_COORDS: [number, number] = [9.03, 38.74];

const markerIcon = L.divIcon({
  className: "maize-map-pin",
  html: `<div style="width:14px;height:14px;border-radius:9999px;background:#1b4332;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

export function FieldMapClient({ logs }: { logs: ScanLog[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView(DEFAULT_COORDS, 6);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    for (const entry of logs) {
      const displayLabel = entry.verified_label ?? entry.disease;
      const marker = L.marker([entry.lat, entry.lng], { icon: markerIcon }).bindPopup(
        `<strong>${displayLabel}</strong><br/>Confidence: ${entry.confidence_pct}%<br/>Status: ${entry.review_status}<br/>${new Date(entry.timestamp).toLocaleString()}`
      );
      layer.addLayer(marker);
    }

    if (logs.length > 0) {
      map.setView([logs[0].lat, logs[0].lng], 12);
    }
  }, [logs]);

  return <div ref={containerRef} className="h-72 w-full rounded-2xl border border-slate-200/80 sm:h-80 lg:h-[420px]" />;
}
