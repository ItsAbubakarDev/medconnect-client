"use client";

import { useEffect, useState } from "react";

import { api } from "./api";
import type { DiscoveryReference } from "./types";

// The reference lists (specialties, conditions, symptoms, treatments, areas, form choices),
// read once per page load and shared.
let cached: DiscoveryReference | null = null;
let inFlight: Promise<DiscoveryReference> | null = null;

export function loadDiscovery(): Promise<DiscoveryReference> {
  if (cached) return Promise.resolve(cached);
  inFlight ??= api<DiscoveryReference>("/discovery", { auth: false }).then((d) => {
    cached = d;
    return d;
  }).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export function useDiscovery(): DiscoveryReference | null {
  const [data, setData] = useState<DiscoveryReference | null>(cached);
  useEffect(() => {
    if (cached) return;
    let cancelled = false;
    loadDiscovery()
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return data;
}

export const VISIT_LABELS = { clinic: "In-clinic visit", video: "Video consultation", audio: "Audio call" } as const;
export const METHOD_LABELS = {
  cash_at_clinic: "Cash at the clinic",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
  bank_transfer: "Bank transfer",
  card: "Debit / credit card",
} as const;
