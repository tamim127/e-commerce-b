"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { ChevronDown, MapPin, Truck } from "lucide-react";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { BD_DIVISIONS, DISTRICT_STORAGE_KEY, estimateDelivery, readDistrict, saveDistrict } from "@/lib/conversion/delivery-estimate";
import { useFeatureSettings } from "./use-feature-settings";
import { useLocale } from "@/lib/i18n/use-locale";

const enDayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });

const safeLocalStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

// The saved district is read like any external store, so every product page agrees and no effect is needed.
const DISTRICT_EVENT = "kroybela:district";
function subscribeDistrict(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === DISTRICT_STORAGE_KEY) callback();
  };
  window.addEventListener(DISTRICT_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DISTRICT_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}
const useSavedDistrict = () => useSyncExternalStore(subscribeDistrict, () => readDistrict(safeLocalStorage()), () => "ঢাকা");

/**
 * Delivery estimate with a district picker (Features v2 #7). Inside/outside Dhaka day ranges come from the site
 * settings; the date range is computed in the browser (Asia/Dhaka) because product pages are prerendered.
 * Renders a list item for the purchase panel's service list.
 */
export function DeliveryEstimate() {
  const selectId = useId();
  const hydrated = useIsHydrated();
  const { settings } = useFeatureSettings();
  const district = useSavedDistrict();
  // "now" is fixed per mount; the estimate is a day-level figure.
  const [now] = useState(() => new Date());
  const estimate = estimateDelivery(district, settings.deliveryEstimates, now);
  const { pick } = useLocale();
  const zoneLabel = estimate.zone === "insideDhaka" ? pick("ঢাকার ভেতরে", "Inside Dhaka") : pick("ঢাকার বাইরে", "Outside Dhaka");
  // English wording of the same range (the Bengali text comes from lib/conversion/delivery-estimate).
  const enFrom = new Date(now.getTime() + estimate.range.minDays * 24 * 60 * 60 * 1000);
  const enTo = new Date(now.getTime() + estimate.range.maxDays * 24 * 60 * 60 * 1000);
  const enDays =
    estimate.range.minDays === estimate.range.maxDays
      ? `${estimate.range.maxDays} ${estimate.range.maxDays === 1 ? "day" : "days"}`
      : `${estimate.range.minDays}–${estimate.range.maxDays} days`;
  const enDate = enFrom.getTime() === enTo.getTime() ? enDayFormat.format(enFrom) : `${enDayFormat.format(enFrom)} – ${enDayFormat.format(enTo)}`;

  function choose(next: string) {
    saveDistrict(safeLocalStorage(), next);
    window.dispatchEvent(new Event(DISTRICT_EVENT));
  }

  return (
    <li className="flex gap-3" data-testid="delivery-estimate">
      <Truck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <strong className="font-semibold text-ink-900">{pick("ডেলিভারি:", "Delivery:")}</strong>
          <label htmlFor={selectId} className="sr-only">
            {pick("আপনার জেলা বেছে নিন", "Choose your district")}
          </label>
          <span className="relative inline-flex items-center">
            <MapPin className="pointer-events-none absolute left-2.5 size-3.5 text-brand-700" aria-hidden />
            <select
              id={selectId}
              value={estimate.district}
              onChange={(event) => choose(event.target.value)}
              className="h-11 min-w-0 appearance-none rounded-lg border border-ink-200 bg-white/80 py-1 pr-8 pl-7 text-sm font-semibold text-ink-900 transition hover:border-brand-400 focus-visible:border-brand-500 md:h-9"
            >
              {BD_DIVISIONS.map((division) => (
                <optgroup key={division.name} label={pick(`${division.name} বিভাগ`, `${division.name} division`)}>
                  {division.districts.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 size-4 text-ink-500" aria-hidden />
          </span>
        </div>
        <p className="mt-1.5 leading-relaxed" aria-live="polite">
          {zoneLabel} <strong className="font-semibold text-ink-900">{pick(estimate.daysText, enDays)}</strong>
          {hydrated ? (
            <>
              {" "}
              · {pick("আনুমানিক", "Estimated to arrive by")} <strong className="font-semibold text-brand-700">{pick(estimate.dateText, enDate)}</strong>{pick(" এর মধ্যে পৌঁছাবে", "")}
            </>
          ) : null}
        </p>
      </div>
    </li>
  );
}
