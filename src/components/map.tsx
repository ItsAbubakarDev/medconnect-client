"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

import { cx } from "./ui";

// Leaflet needs the browser (window): loaded on the client only. The placeholders have the
// same height as the map, so nothing jumps when it arrives.
function MapSkeleton() {
  return <div className="skeleton h-full w-full rounded-card" role="status" aria-label="Loading map" />;
}

const PinPickerMapInner = dynamic(() => import("./map-view").then((m) => m.PinPickerMap), {
  ssr: false,
  loading: () => <MapSkeleton />,
});

const PointsMapInner = dynamic(() => import("./map-view").then((m) => m.PointsMap), {
  ssr: false,
  loading: () => <MapSkeleton />,
});

export function PinPickerMap(props: ComponentProps<typeof PinPickerMapInner>) {
  return (
    <div className="h-72 w-full">
      <PinPickerMapInner {...props} />
    </div>
  );
}

export function PointsMap({ height = "h-80", ...props }: ComponentProps<typeof PointsMapInner>) {
  return (
    <div className={cx(height, "w-full")}>
      <PointsMapInner {...props} height="h-full" />
    </div>
  );
}

export type { MapPoint } from "./map-view";
