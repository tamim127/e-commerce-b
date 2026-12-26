"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isWelcomeOfferPath } from "@/lib/conversion/welcome-offer";
import { FestivalDecor } from "./festival-decor";
import { FloatingChat } from "./floating-chat";
import { useFeatureSettings } from "./use-feature-settings";

/** The welcome card code is loaded only on the home page after the browser is idle; it is never part of the first HTML. */
const WelcomeOfferPopup = dynamic(() => import("./welcome-offer-popup"), { ssr: false, loading: () => null });

/**
 * Storefront extras mounted once in the shop layout (Features v2 #2, #3, #8): festival decoration, floating chat and
 * the welcome offer card (home page only, never a modal). Each renders nothing unless its owner setting is on.
 */
export function StorefrontExtras() {
  const { settings } = useFeatureSettings();
  const idle = useIdle();
  const pathname = usePathname();
  return (
    <>
      <FestivalDecor theme={settings.festivalTheme} />
      <FloatingChat />
      {idle && isWelcomeOfferPath(pathname) ? <WelcomeOfferPopup /> : null}
    </>
  );
}

function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const ric = window.requestIdleCallback as ((cb: () => void, opts?: { timeout: number }) => number) | undefined;
    if (ric) {
      const id = ric(() => setIdle(true), { timeout: 3000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => setIdle(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  return idle;
}
