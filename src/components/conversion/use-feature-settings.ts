"use client";

import { useEffect, useSyncExternalStore } from "react";
import { defaultFeatureSettings, fetchFeatureSettings, type FeatureSettings } from "@/lib/api/features-a12";

/**
 * One read of the feature settings per page load, shared by every component (popup, chat, cart bar, product page).
 * `ready` is false until the read finished; components that would change size when the value arrives wait for it.
 */
let current: FeatureSettings | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load(): void {
  if (current || pending) return;
  pending = fetchFeatureSettings().then((settings) => {
    current = settings;
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => current;
const getServerSnapshot = () => null;

export interface FeatureSettingsState {
  settings: FeatureSettings;
  ready: boolean;
}

const FALLBACK = defaultFeatureSettings();

export function useFeatureSettings(): FeatureSettingsState {
  const loaded = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(load, []);
  return loaded ? { settings: loaded, ready: true } : { settings: FALLBACK, ready: false };
}

/** Test hook: forget the cached read. */
export function resetFeatureSettingsForTests(next: FeatureSettings | null = null): void {
  current = next;
  pending = null;
  listeners.forEach((listener) => listener());
}
