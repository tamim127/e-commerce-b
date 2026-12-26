"use client";

import { useState, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAdminI18n } from "../admin-i18n";
import { useCan } from "../admin-context";
import { RequirePermission } from "../require-permission";
import { Card, PageHeader } from "../ui";
import { CampaignsPanel } from "./campaigns-panel";
import { CouponsPanel } from "./coupons-panel";
import { TodayDealPanel } from "./today-deal-panel";

type Tab = "coupons" | "flash-sales" | "banners" | "deal";

const TABS: { id: Tab; label: string; labelEn: string; perm: string }[] = [
  { id: "coupons", label: "কুপন", labelEn: "Coupons", perm: "coupons:write" },
  { id: "flash-sales", label: "ফ্ল্যাশ সেল", labelEn: "Flash sales", perm: "campaigns:write" },
  { id: "banners", label: "প্রচারণা ব্যানার", labelEn: "Promo banners", perm: "campaigns:write" },
  { id: "deal", label: "আজকের ডিল", labelEn: "Today's deal", perm: "campaigns:write" },
];

export function MarketingScreen() {
  return (
    <RequirePermission anyOf={["coupons:write", "campaigns:write"]}>
      <Marketing />
    </RequirePermission>
  );
}

function Marketing() {
  const { pick } = useAdminI18n();
  const canCoupons = useCan("coupons:write");
  const canCampaigns = useCan("campaigns:write");
  const tabs = TABS.filter((t) => (t.perm === "coupons:write" ? canCoupons : canCampaigns));
  const params = useSearchParams();
  const requested = params.get("tab");
  const [active, setActive] = useState<Tab>(() => tabs.find((t) => t.id === requested)?.id ?? tabs[0].id);

  function onKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = tabs[(index + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    setActive(next.id);
    document.getElementById(`mkt-tab-${next.id}`)?.focus();
  }

  return (
    <>
      <PageHeader
        title={pick("মার্কেটিং", "Marketing")}
        description={pick(
          "কুপন, ফ্ল্যাশ সেল ও প্রচারণা ব্যানার। হোম পেজের হিরো ব্যানার কনটেন্ট অংশে পরিচালিত হয়।",
          "Coupons, flash sales and promo banners. The home page hero banner is managed under Content.",
        )}
      />
      <div role="tablist" aria-label={pick("মার্কেটিং বিভাগ", "Marketing sections")} className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            id={`mkt-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            aria-controls={`mkt-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active === t.id ? "border-brand-600 text-brand-800" : "border-transparent text-ink-600 hover:text-ink-900",
            )}
          >
            {pick(t.label, t.labelEn)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`mkt-panel-${active}`} aria-labelledby={`mkt-tab-${active}`}>
        <Card>
          {active === "coupons" ? <CouponsPanel /> : null}
          {active === "flash-sales" ? <CampaignsPanel key="flash" type="FLASH_SALE" /> : null}
          {active === "banners" ? <CampaignsPanel key="banner" type="BANNER" /> : null}
          {active === "deal" ? <TodayDealPanel /> : null}
        </Card>
      </div>
    </>
  );
}
