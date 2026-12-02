"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type Drop = { lat: number; lng: number; label: string; done: boolean };

/** The pharmacy, its delivery radius, and each delivery's DIGIPIN point (OpenStreetMap tiles). */
export function DeliveryMap({ center, radiusKm, drops }: { center: { lat: number; lng: number; label: string }; radiusKm: number; drops: Drop[] }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      // frame the pharmacy and its open deliveries (or the delivery radius when there are none)
      const open = drops.filter((d) => !d.done);
      const bounds =
        open.length > 0
          ? L.latLngBounds([[center.lat, center.lng], ...open.map((d) => [d.lat, d.lng] as [number, number])]).pad(0.7)
          : L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000);
      map = L.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map);
      L.circle([center.lat, center.lng], { radius: radiusKm * 1000, color: "#0f766e", weight: 1, fillOpacity: 0.04 }).addTo(map);
      L.circleMarker([center.lat, center.lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#0c0c10", fillOpacity: 1 })
        .addTo(map)
        .bindTooltip(center.label, { permanent: true, direction: "top", offset: [0, -10] });
      for (const d of drops) {
        L.circleMarker([d.lat, d.lng], { radius: 7, color: "#fff", weight: 2, fillColor: d.done ? "#9a9aa4" : "#4338ca", fillOpacity: 1 })
          .addTo(map)
          .bindTooltip(d.label, { direction: d.lng < center.lng ? "left" : "right", offset: [d.lng < center.lng ? -8 : 8, 0], permanent: !d.done });
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [center, radiusKm, drops]);

  return <div ref={el} className="h-[22rem] w-full overflow-hidden rounded-[var(--radius-panel)]" role="img" aria-label="Map of delivery points" />;
}
