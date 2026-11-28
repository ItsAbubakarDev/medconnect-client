"use client";

import dynamic from "next/dynamic";

// Leaflet needs the browser (window): loaded on the client only.
export const PinPickerMap = dynamic(() => import("./map-view").then((m) => m.PinPickerMap), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-lg bg-slate-100" />,
});

export const PointsMap = dynamic(() => import("./map-view").then((m) => m.PointsMap), {
  ssr: false,
  loading: () => <div className="h-80 w-full animate-pulse rounded-lg bg-slate-100" />,
});

export type { MapPoint } from "./map-view";
