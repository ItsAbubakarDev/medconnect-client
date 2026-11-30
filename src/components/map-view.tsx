"use client";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useRef } from "react";

// OpenStreetMap's own tiles (free, no key). Fine for low traffic; a busy production site
// should switch to a tile provider (see OSM's tile usage policy).
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const PAKISTAN: [number, number] = [30.3753, 69.3451];

/*
 * Leaflet needs plain colour strings, so the pin colours are read from the design tokens in
 * globals.css at runtime. The fallbacks are the same token values (brand-700, accent-600,
 * surface), only used if a variable isn't emitted in the stylesheet.
 */
const TOKEN_FALLBACKS = { "--color-brand-700": "#0f766e", "--color-accent-600": "#ea580c", "--color-surface": "#ffffff" } as const;
function token(name: keyof typeof TOKEN_FALLBACKS): string {
  const value = typeof window !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : "";
  return value || TOKEN_FALLBACKS[name];
}

function pinIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:${token("--color-brand-700")};border:3px solid ${token("--color-surface")};box-shadow:0 1px 4px rgba(15,23,42,.4)"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function baseMap(el: HTMLDivElement, center: [number, number], zoom: number) {
  const map = L.map(el, { scrollWheelZoom: false }).setView(center, zoom);
  L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
  return map;
}

const FRAME = "relative isolate z-0 w-full overflow-hidden rounded-card border border-line";

/** Drop (or drag) a pin: the clinic's place on the map. */
export function PinPickerMap({
  lat,
  lng,
  center,
  onChange,
}: {
  lat: number | null;
  lng: number | null;
  center?: [number, number] | null;
  onChange: (lat: number, lng: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!el.current) return;
    const start: [number, number] = lat !== null && lng !== null ? [lat, lng] : center ?? PAKISTAN;
    const map = baseMap(el.current, start, lat !== null ? 15 : center ? 12 : 5);
    mapRef.current = map;
    const icon = pinIcon();
    const place = (p: L.LatLng) => {
      const rounded = (n: number) => Math.round(n * 1e6) / 1e6;
      if (!markerRef.current) {
        markerRef.current = L.marker(p, { icon, draggable: true }).addTo(map);
        markerRef.current.on("dragend", () => {
          const at = markerRef.current!.getLatLng();
          changeRef.current(rounded(at.lat), rounded(at.lng));
        });
      } else markerRef.current.setLatLng(p);
      changeRef.current(rounded(p.lat), rounded(p.lng));
    };
    if (lat !== null && lng !== null) {
      markerRef.current = L.marker([lat, lng], { icon, draggable: true }).addTo(map);
      markerRef.current.on("dragend", () => {
        const at = markerRef.current!.getLatLng();
        changeRef.current(Math.round(at.lat * 1e6) / 1e6, Math.round(at.lng * 1e6) / 1e6);
      });
    }
    map.on("click", (e: L.LeafletMouseEvent) => place(e.latlng));
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // The map is set up once; later pin moves come from the map itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (center && mapRef.current && !markerRef.current) mapRef.current.setView(center, 12);
  }, [center]);

  return <div ref={el} className={`${FRAME} h-full min-h-72`} role="application" aria-label="Map: click to drop the clinic's pin" />;
}

export interface MapPoint {
  lat: number;
  lng: number;
  label: string;
  sub?: string;
  href?: string;
}

/** Clinics (or the patient) on a map; each pin opens its label and link. */
export function PointsMap({ points, you, height = "h-80" }: { points: MapPoint[]; you?: [number, number] | null; height?: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const map = baseMap(el.current, points[0] ? [points[0].lat, points[0].lng] : you ?? PAKISTAN, points.length ? 13 : 5);
    const ring = token("--color-surface");
    const clinic = token("--color-brand-700");
    const bounds: L.LatLngExpression[] = [];
    for (const p of points) {
      const marker = L.circleMarker([p.lat, p.lng], { radius: 9, color: ring, weight: 2, fillColor: clinic, fillOpacity: 1 }).addTo(map);
      const safe = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
      marker.bindPopup(
        `<strong>${safe(p.label)}</strong>${p.sub ? `<br>${safe(p.sub)}` : ""}${p.href ? `<br><a href="${safe(p.href)}">Open profile</a>` : ""}`,
      );
      bounds.push([p.lat, p.lng]);
    }
    if (you) {
      L.circleMarker(you, { radius: 7, color: ring, weight: 2, fillColor: token("--color-accent-600"), fillOpacity: 1 }).addTo(map).bindPopup("You are here");
      bounds.push(you);
    }
    if (bounds.length > 1) map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 15 });
    return () => {
      map.remove();
    };
  }, [points, you]);
  return <div ref={el} className={`${FRAME} ${height}`} role="region" aria-label="Map of clinic locations" />;
}
