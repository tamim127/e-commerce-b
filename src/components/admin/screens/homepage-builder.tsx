"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Images,
  LayoutGrid,
  Megaphone,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wand2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch, useApiQuery, type Page } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useAdminI18n } from "../admin-i18n";
import type { AdminCategory, AdminProduct } from "../catalog/types";
import { ConfirmDialog } from "../confirm-dialog";
import { ImageUploadField } from "../image-upload";
import { RequirePermission } from "../require-permission";
import { Card, CheckboxField, ErrorState, InlineError, LoadingState, PageHeader, SelectField, StatusBadge, TextAreaField, TextField } from "../ui";

// ---------------------------------------------------------------- Types

type SectionType = "BUILTIN" | "PRODUCT_LIST" | "CATEGORY_GRID" | "RICH_TEXT" | "PROMO_BANNER";
type Block = "saleHero" | "hero" | "trust" | "categories" | "todayDeal" | "flashSale" | "showcase" | "bento" | "brands" | "recentlyViewed" | "newsletter";

interface Section {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  titleEn: string | null;
  subtitleEn: string | null;
  type: SectionType;
  config: Record<string, unknown>;
  position: number;
  enabled: boolean;
}

interface TrustRow {
  icon: string;
  title: string;
  titleEn: string;
  text: string;
  textEn: string;
}

interface BannerRow {
  id: string;
  active: boolean;
}

const BLOCK_INFO: Record<Block, { bn: string; en: string; hintBn: string; hintEn: string; heading?: boolean; body?: boolean; trust?: boolean }> = {
  saleHero: { bn: "সেল ব্যানার", en: "Sale banner", hintBn: "চলমান ফ্ল্যাশ সেল থাকলে বড় ব্যানার দেখায় (মার্কেটিং থেকে সেল চালান)।", hintEn: "Shows a large banner while a flash sale runs (start sales in Marketing)." },
  hero: { bn: "হিরো স্লাইডার", en: "Hero slider", hintBn: "আপনার হিরো ব্যানার থাকলে সেগুলো দেখায়, না থাকলে পণ্য থেকে স্বয়ংক্রিয় স্লাইড।", hintEn: "Shows your hero banners; without banners it builds slides from your products." },
  trust: { bn: "সুবিধার তালিকা", en: "Service promises", hintBn: "ডেলিভারি, পেমেন্ট, রিটার্ন ইত্যাদির ছোট তালিকা।", hintEn: "Short list of delivery, payment and return promises.", trust: true },
  categories: { bn: "ক্যাটাগরি", en: "Categories", hintBn: "সব প্রধান ক্যাটাগরি ছবিসহ।", hintEn: "All main categories with images.", heading: true },
  todayDeal: { bn: "আজকের ডিল", en: "Today's deal", hintBn: "মার্কেটিং থেকে সেট করা আজকের ডিল।", hintEn: "The deal of the day set in Marketing." },
  flashSale: { bn: "ফ্ল্যাশ সেল", en: "Flash sale", hintBn: "চলমান সেলের পণ্য ও কাউন্টডাউন।", hintEn: "Products and countdown of the running sale.", heading: true },
  showcase: { bn: "আপনার জন্য বাছাই", en: "Picked for you", hintBn: "ট্রেন্ডিং, বেস্টসেলার ও সেরা রেটিং ট্যাব।", hintEn: "Trending, best-selling and top-rated tabs.", heading: true },
  bento: { bn: "প্রোমো টাইল", en: "Promo tiles", hintBn: "ক্যাটাগরি অনুযায়ী সেরা পণ্যের টাইল।", hintEn: "Tiles with top products per category." },
  brands: { bn: "ব্র্যান্ড", en: "Brands", hintBn: "ফিচার্ড ব্র্যান্ডগুলো।", hintEn: "Your featured brands.", heading: true },
  recentlyViewed: { bn: "সম্প্রতি দেখা", en: "Recently viewed", hintBn: "ক্রেতা সম্প্রতি যে পণ্য দেখেছেন।", hintEn: "Products the visitor looked at recently." },
  newsletter: { bn: "নিউজলেটার", en: "Newsletter", hintBn: "ইমেইল সাবস্ক্রিপশন ফর্ম।", hintEn: "Email sign-up form.", heading: true, body: true },
};

const TYPE_INFO: Record<Exclude<SectionType, "BUILTIN">, { icon: LucideIcon; bn: string; en: string; descBn: string; descEn: string; tone: string }> = {
  PROMO_BANNER: { icon: Megaphone, bn: "প্রোমো ব্যানার", en: "Promo banner", descBn: "বড় ছবি, লেখা ও বোতাম, যেকোনো পাতায় লিংক।", descEn: "Large image with text and a button linking anywhere.", tone: "bg-promo-50 text-promo-700" },
  PRODUCT_LIST: { icon: ShoppingBag, bn: "পণ্যের তালিকা", en: "Product list", descBn: "নতুন, বেস্টসেলার, ছাড়ের পণ্য, ক্যাটাগরি বা নিজে বাছাই।", descEn: "New, best-selling, discounted, by category or hand-picked.", tone: "bg-brand-50 text-brand-700" },
  CATEGORY_GRID: { icon: LayoutGrid, bn: "ক্যাটাগরি গ্রিড", en: "Category grid", descBn: "বাছাই করা ক্যাটাগরি ছবিসহ।", descEn: "Chosen categories with their images.", tone: "bg-sky-50 text-sky-700" },
  RICH_TEXT: { icon: FileText, bn: "লেখা", en: "Text", descBn: "শিরোনাম ও অনুচ্ছেদ, যেমন আমাদের গল্প।", descEn: "Heading and paragraphs, e.g. your story.", tone: "bg-violet-50 text-violet-700" },
};

const TRUST_ICON_OPTIONS = [
  { value: "truck", bn: "ডেলিভারি ট্রাক", en: "Delivery truck" },
  { value: "wallet", bn: "টাকা / পেমেন্ট", en: "Money / payment" },
  { value: "rotate", bn: "রিটার্ন", en: "Returns" },
  { value: "headset", bn: "সাপোর্ট", en: "Support" },
  { value: "shield", bn: "নিরাপত্তা", en: "Safety" },
  { value: "gift", bn: "উপহার", en: "Gift" },
  { value: "clock", bn: "সময়", en: "Time" },
  { value: "star", bn: "তারকা", en: "Star" },
];

const str = (v: unknown) => (typeof v === "string" ? v : "");
const slugify = (s: string) =>
  `${s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30) || "section"}-${Math.random().toString(36).slice(2, 7)}`;

// ---------------------------------------------------------------- Bilingual field pair

function BiField({
  label,
  bn,
  en,
  onBn,
  onEn,
  area,
  required,
  error,
  hint,
}: {
  label: string;
  bn: string;
  en: string;
  onBn: (v: string) => void;
  onEn: (v: string) => void;
  area?: boolean;
  required?: boolean;
  error?: string;
  hint?: string;
}) {
  const { pick } = useAdminI18n();
  const Field = area ? TextAreaField : TextField;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} · ${pick("বাংলা", "Bangla")}`} value={bn} onChange={(e) => onBn(e.target.value)} required={required} error={error} hint={hint} />
      <Field label={`${label} · English`} value={en} onChange={(e) => onEn(e.target.value)} hint={pick("খালি রাখলে বাংলাই দেখাবে", "Empty shows the Bangla text")} />
    </div>
  );
}

// ---------------------------------------------------------------- Editor dialog

interface Draft {
  type: SectionType;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

function draftOf(s: Section | null, type: SectionType): Draft {
  return {
    type: s?.type ?? type,
    title: s?.title ?? "",
    titleEn: s?.titleEn ?? "",
    subtitle: s?.subtitle ?? "",
    subtitleEn: s?.subtitleEn ?? "",
    enabled: s?.enabled ?? true,
    config: s?.config ?? (type === "PRODUCT_LIST" ? { source: "new", limit: 10 } : type === "CATEGORY_GRID" ? { limit: 12 } : type === "PROMO_BANNER" ? { align: "left", theme: "dark" } : {}),
  };
}

function SectionEditor({ section, newType, onClose }: { section: Section | null; newType: SectionType; onClose: (saved: boolean) => void }) {
  const { pick } = useAdminI18n();
  const m = useMutation();
  const [d, setD] = useState<Draft>(() => draftOf(section, newType));
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setC = (patch: Record<string, unknown>) => setD((x) => ({ ...x, config: { ...x.config, ...patch } }));
  const c = d.config;
  const block = str(c.block) as Block;
  const info = d.type === "BUILTIN" ? BLOCK_INFO[block] : null;
  const needsLists = d.type === "PRODUCT_LIST" || d.type === "CATEGORY_GRID";
  const categories = useApiQuery<{ items: AdminCategory[] }>(needsLists ? "/admin/categories" : null);
  const products = useApiQuery<Page<AdminProduct>>(d.type === "PRODUCT_LIST" && c.source === "manual" ? "/admin/products" : null, { pageSize: 100, status: "ACTIVE" });
  const [productQ, setProductQ] = useState("");
  const trust: TrustRow[] = Array.isArray(c.items)
    ? (c.items as Record<string, unknown>[]).map((i) => ({ icon: str(i.icon) || "star", title: str(i.title), titleEn: str(i.titleEn), text: str(i.text), textEn: str(i.textEn) }))
    : [];
  const setTrust = (rows: TrustRow[]) => setC({ items: rows });

  async function save() {
    const title = d.type === "PROMO_BANNER" ? d.title || str(c.heading) || pick("প্রোমো ব্যানার", "Promo banner") : d.title;
    const body = {
      title,
      titleEn: d.titleEn || null,
      subtitle: d.subtitle || null,
      subtitleEn: d.subtitleEn || null,
      type: d.type,
      enabled: d.enabled,
      config: d.config,
      ...(section ? {} : { key: slugify(d.titleEn || title) }),
    };
    const ok = await m.run(
      () => (section ? apiFetch(`/admin/content/home-sections/${section.id}`, { method: "PATCH", json: body }) : apiFetch("/admin/content/home-sections", { method: "POST", json: body })),
      section ? pick("সেকশন হালনাগাদ হয়েছে", "Section updated") : pick("সেকশন যোগ হয়েছে", "Section added"),
    );
    if (ok !== undefined) onClose(true);
  }

  const TypeIcon = d.type === "BUILTIN" ? Sparkles : TYPE_INFO[d.type].icon;
  const heading = info ? pick(info.bn, info.en) : d.type !== "BUILTIN" ? pick(TYPE_INFO[d.type].bn, TYPE_INFO[d.type].en) : "";
  const shownProducts = (products.data?.items ?? []).filter((p) => !productQ || `${p.name} ${p.nameEn ?? ""}`.toLowerCase().includes(productQ.toLowerCase()));
  const picked = Array.isArray(c.productIds) ? (c.productIds as string[]) : [];
  const pickedCats = Array.isArray(c.categorySlugs) ? (c.categorySlugs as string[]) : [];
  const topCats = categories.data?.items ?? [];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-0 sm:max-w-2xl">
        <DialogHeader className="sticky top-0 z-10 border-b border-ink-100 bg-white/95 px-6 py-4 backdrop-blur">
          <DialogTitle className="flex items-center gap-3 text-lg">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <TypeIcon className="size-4" aria-hidden />
            </span>
            {section ? pick(`সম্পাদনা: ${heading}`, `Edit: ${heading}`) : pick(`নতুন ${heading}`, `New ${heading.toLowerCase()}`)}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-5 px-6 pt-2 pb-6"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <InlineError message={m.error} />

          {info ? <p className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-600">{pick(info.hintBn, info.hintEn)}</p> : null}

          {d.type === "BUILTIN" && block === "hero" ? (
            <p className="text-sm text-ink-600">
              {pick("স্লাইডের ছবি ও লেখা বদলাতে ", "To change the slides, edit ")}
              <Link href="/admin/content?tab=banners" className="font-semibold text-brand-700 underline">
                {pick("হিরো ব্যানার", "Hero banners")}
              </Link>
              {pick(" খুলুন।", ".")}
            </p>
          ) : null}

          {info?.heading ? (
            <BiField
              label={pick("শিরোনাম (খালি = আগের মতো)", "Heading (empty = default)")}
              bn={str(c.heading)}
              en={str(c.headingEn)}
              onBn={(v) => setC({ heading: v })}
              onEn={(v) => setC({ headingEn: v })}
              error={m.fieldErrors.config}
            />
          ) : null}
          {info?.body ? (
            <BiField label={pick("ছোট বিবরণ", "Short description")} bn={str(c.body)} en={str(c.bodyEn)} onBn={(v) => setC({ body: v })} onEn={(v) => setC({ bodyEn: v })} area />
          ) : null}

          {info?.trust ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-ink-800">{pick("সুবিধাগুলো (খালি = আগের তালিকা)", "Promises (empty = default list)")}</p>
                <Button type="button" variant="outline" size="sm" disabled={trust.length >= 6} onClick={() => setTrust([...trust, { icon: "truck", title: "", titleEn: "", text: "", textEn: "" }])}>
                  <Plus aria-hidden /> {pick("যোগ করুন", "Add")}
                </Button>
              </div>
              {trust.map((row, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-ink-200/70 p-4">
                  <div className="flex items-end gap-3">
                    <SelectField
                      className="flex-1"
                      label={pick("আইকন", "Icon")}
                      value={row.icon}
                      onChange={(e) => setTrust(trust.map((r, j) => (j === i ? { ...r, icon: e.target.value } : r)))}
                      options={TRUST_ICON_OPTIONS.map((o) => ({ value: o.value, label: pick(o.bn, o.en) }))}
                    />
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={pick("সরান", "Remove")} onClick={() => setTrust(trust.filter((_, j) => j !== i))}>
                      <X aria-hidden />
                    </Button>
                  </div>
                  <BiField label={pick("শিরোনাম", "Title")} bn={row.title} en={row.titleEn} required onBn={(v) => setTrust(trust.map((r, j) => (j === i ? { ...r, title: v } : r)))} onEn={(v) => setTrust(trust.map((r, j) => (j === i ? { ...r, titleEn: v } : r)))} />
                  <BiField label={pick("বিবরণ", "Text")} bn={row.text} en={row.textEn} onBn={(v) => setTrust(trust.map((r, j) => (j === i ? { ...r, text: v } : r)))} onEn={(v) => setTrust(trust.map((r, j) => (j === i ? { ...r, textEn: v } : r)))} />
                </div>
              ))}
            </div>
          ) : null}

          {d.type !== "BUILTIN" && d.type !== "PROMO_BANNER" ? (
            <>
              <BiField label={pick("শিরোনাম", "Title")} bn={d.title} en={d.titleEn} onBn={(v) => set({ title: v })} onEn={(v) => set({ titleEn: v })} required error={m.fieldErrors.title} />
              {d.type !== "RICH_TEXT" ? <BiField label={pick("উপশিরোনাম", "Subtitle")} bn={d.subtitle} en={d.subtitleEn} onBn={(v) => set({ subtitle: v })} onEn={(v) => set({ subtitleEn: v })} /> : null}
            </>
          ) : null}

          {d.type === "RICH_TEXT" ? (
            <BiField label={pick("লেখা", "Text")} bn={str(c.body)} en={str(c.bodyEn)} onBn={(v) => setC({ body: v })} onEn={(v) => setC({ bodyEn: v })} area required error={m.fieldErrors.config} hint={pick("নতুন অনুচ্ছেদের জন্য একটা ফাঁকা লাইন দিন", "Leave a blank line between paragraphs")} />
          ) : null}

          {d.type === "PRODUCT_LIST" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  label={pick("কোন পণ্য দেখাবে", "Which products")}
                  value={str(c.source) || "new"}
                  onChange={(e) => setC({ source: e.target.value })}
                  options={[
                    { value: "new", label: pick("নতুন পণ্য", "Newest") },
                    { value: "bestseller", label: pick("বেস্টসেলার", "Best sellers") },
                    { value: "featured", label: pick("ফিচার্ড পণ্য", "Featured") },
                    { value: "deals", label: pick("ছাড়ের পণ্য", "Discounted") },
                    { value: "category", label: pick("একটি ক্যাটাগরি থেকে", "From one category") },
                    { value: "manual", label: pick("নিজে বাছাই করুন", "Hand-picked") },
                  ]}
                />
                <TextField
                  label={pick("কতগুলো পণ্য (১–২৪)", "How many (1–24)")}
                  type="number"
                  min={1}
                  max={24}
                  value={String(c.limit ?? 10)}
                  onChange={(e) => setC({ limit: Number(e.target.value) })}
                />
              </div>
              {c.source === "category" ? (
                <SelectField
                  label={pick("ক্যাটাগরি", "Category")}
                  value={str(c.categorySlug)}
                  onChange={(e) => setC({ categorySlug: e.target.value })}
                  options={[{ value: "", label: pick("বেছে নিন…", "Choose…") }, ...topCats.map((x) => ({ value: x.slug, label: pick(x.name, x.nameEn || x.name) }))]}
                  error={m.fieldErrors.config}
                />
              ) : null}
              {c.source === "manual" ? (
                <div className="space-y-2">
                  <TextField label={pick("পণ্য খুঁজুন", "Find products")} value={productQ} onChange={(e) => setProductQ(e.target.value)} hint={pick(`${picked.length}টি বাছাই করা`, `${picked.length} selected`)} />
                  <ul className="max-h-60 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-ink-200/70">
                    {products.loading ? <li className="p-3 text-sm text-ink-500">{pick("লোড হচ্ছে…", "Loading…")}</li> : null}
                    {shownProducts.map((p) => {
                      const on = picked.includes(p.id);
                      return (
                        <li key={p.id}>
                          <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-ink-50">
                            <input
                              type="checkbox"
                              className="size-4 accent-brand-600"
                              checked={on}
                              onChange={() => setC({ productIds: on ? picked.filter((x) => x !== p.id) : [...picked, p.id].slice(0, 24) })}
                            />
                            <span className="flex-1 truncate">{pick(p.name, p.nameEn || p.name)}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  {m.fieldErrors.config ? <p className="text-xs text-rose-700">{m.fieldErrors.config}</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {d.type === "CATEGORY_GRID" ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink-800">{pick("ক্যাটাগরি (কিছু না বাছলে সব প্রধান ক্যাটাগরি)", "Categories (none chosen = all main categories)")}</p>
              <div className="grid max-h-60 gap-1 overflow-y-auto rounded-xl border border-ink-200/70 p-2 sm:grid-cols-2">
                {(categories.data?.items ?? []).map((x) => {
                  const on = pickedCats.includes(x.slug);
                  return (
                    <label key={x.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-50">
                      <input type="checkbox" className="size-4 accent-brand-600" checked={on} onChange={() => setC({ categorySlugs: on ? pickedCats.filter((s) => s !== x.slug) : [...pickedCats, x.slug] })} />
                      <span className={cn("truncate", x.parentId && "text-ink-500")}>{pick(x.name, x.nameEn || x.name)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          {d.type === "PROMO_BANNER" ? (
            <div className="space-y-4">
              <ImageUploadField label={pick("ছবি (ডেস্কটপ)", "Image (desktop)")} value={str(c.imageUrl) || null} onChange={(url) => setC({ imageUrl: url ?? "" })} hint={pick("চওড়া ছবি, যেমন ১৬০০×৫০০", "Wide image, e.g. 1600×500")} required error={m.fieldErrors.config} />
              <ImageUploadField label={pick("ছবি (মোবাইল, ঐচ্ছিক)", "Image (mobile, optional)")} value={str(c.mobileImageUrl) || null} onChange={(url) => setC({ mobileImageUrl: url ?? "" })} />
              <BiField label={pick("শিরোনাম", "Heading")} bn={str(c.heading)} en={str(c.headingEn)} onBn={(v) => setC({ heading: v })} onEn={(v) => setC({ headingEn: v })} />
              <BiField label={pick("লেখা", "Text")} bn={str(c.text)} en={str(c.textEn)} onBn={(v) => setC({ text: v })} onEn={(v) => setC({ textEn: v })} area />
              <BiField label={pick("বোতামের লেখা", "Button label")} bn={str(c.ctaLabel)} en={str(c.ctaLabelEn)} onBn={(v) => setC({ ctaLabel: v })} onEn={(v) => setC({ ctaLabelEn: v })} />
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField label={pick("লিংক", "Link")} placeholder="/sale" value={str(c.linkUrl)} onChange={(e) => setC({ linkUrl: e.target.value })} hint={pick("/ দিয়ে শুরু বা https://", "Starts with / or https://")} />
                <SelectField label={pick("লেখার অবস্থান", "Text position")} value={str(c.align) || "left"} onChange={(e) => setC({ align: e.target.value })} options={[{ value: "left", label: pick("বামে", "Left") }, { value: "center", label: pick("মাঝে", "Centre") }]} />
                <SelectField label={pick("রং", "Style")} value={str(c.theme) || "dark"} onChange={(e) => setC({ theme: e.target.value })} options={[{ value: "dark", label: pick("গাঢ় ছবি, সাদা লেখা", "Dark image, white text") }, { value: "light", label: pick("হালকা ছবি, কালো লেখা", "Light image, dark text") }]} />
              </div>
            </div>
          ) : null}

          <CheckboxField label={pick("হোমপেজে দেখান", "Show on the homepage")} checked={d.enabled} onChange={(e) => set({ enabled: e.target.checked })} />

          <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
            <Button type="button" variant="outline" onClick={() => onClose(false)}>
              {pick("বাতিল", "Cancel")}
            </Button>
            <Button type="submit" disabled={m.pending}>
              {m.pending ? pick("সংরক্ষণ হচ্ছে…", "Saving…") : pick("সংরক্ষণ করুন", "Save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Add-section picker

function AddPicker({ onPick, onClose }: { onPick: (t: Exclude<SectionType, "BUILTIN">) => void; onClose: () => void }) {
  const { pick } = useAdminI18n();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl bg-white p-6 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{pick("নতুন সেকশন যোগ করুন", "Add a section")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(TYPE_INFO) as Array<keyof typeof TYPE_INFO>).map((t) => {
            const i = TYPE_INFO[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => onPick(t)}
                className="group flex flex-col items-start gap-3 rounded-2xl border border-ink-200/70 p-4 text-left transition hover:border-brand-300 hover:shadow-card-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className={cn("grid size-10 place-items-center rounded-xl", i.tone)}>
                  <i.icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold text-ink-900">{pick(i.bn, i.en)}</span>
                  <span className="mt-0.5 block text-xs text-ink-500">{pick(i.descBn, i.descEn)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Screen

function describe(s: Section, pick: (bn: string, en: string) => string): string {
  const c = s.config;
  if (s.type === "BUILTIN") {
    const info = BLOCK_INFO[str(c.block) as Block];
    const custom = str(c.heading) ? pick(`শিরোনাম: “${str(c.heading)}”`, `Heading: “${str(c.headingEn) || str(c.heading)}”`) : null;
    return custom ?? (info ? pick(info.hintBn, info.hintEn) : "");
  }
  if (s.type === "PRODUCT_LIST") {
    const src: Record<string, [string, string]> = {
      new: ["নতুন পণ্য", "Newest"],
      bestseller: ["বেস্টসেলার", "Best sellers"],
      featured: ["ফিচার্ড", "Featured"],
      deals: ["ছাড়ের পণ্য", "Discounted"],
      category: [`ক্যাটাগরি: ${str(c.categorySlug)}`, `Category: ${str(c.categorySlug)}`],
      manual: [`${Array.isArray(c.productIds) ? c.productIds.length : 0}টি বাছাই করা`, `${Array.isArray(c.productIds) ? c.productIds.length : 0} hand-picked`],
    };
    const [bn, en] = src[str(c.source)] ?? ["", ""];
    return pick(`${bn} · সর্বোচ্চ ${String(c.limit ?? "")}`, `${en} · up to ${String(c.limit ?? "")}`);
  }
  if (s.type === "PROMO_BANNER") return str(c.heading) || str(c.linkUrl) || pick("ছবিসহ ব্যানার", "Image banner");
  if (s.type === "CATEGORY_GRID") return Array.isArray(c.categorySlugs) && c.categorySlugs.length ? pick(`${c.categorySlugs.length}টি ক্যাটাগরি`, `${c.categorySlugs.length} categories`) : pick("সব প্রধান ক্যাটাগরি", "All main categories");
  return str(c.body).slice(0, 90);
}

function BuilderBody() {
  const { pick, digits } = useAdminI18n();
  const list = useApiQuery<Section[]>("/admin/content/home-sections");
  const banners = useApiQuery<BannerRow[]>("/admin/content/banners");
  const [editing, setEditing] = useState<{ section: Section | null; type: SectionType } | null>(null);
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<Section | null>(null);
  const [busy, setBusy] = useState(false);
  const sections = useMemo(() => list.data ?? [], [list.data]);
  const hasBuiltins = sections.some((s) => s.type === "BUILTIN");
  const liveBanners = (banners.data ?? []).filter((b) => b.active).length;

  async function setup() {
    setBusy(true);
    try {
      await apiFetch("/admin/content/home-sections/defaults", { method: "POST" });
      toast.success(pick("হোমপেজ বিল্ডার চালু হয়েছে", "Homepage builder is ready"));
      list.reload();
    } catch {
      toast.error(pick("চালু করা যায়নি, আবার চেষ্টা করুন", "Could not set up, please try again"));
    } finally {
      setBusy(false);
    }
  }

  async function move(from: number, to: number) {
    if (to < 0 || to >= sections.length) return;
    const ids = sections.map((s) => s.id);
    const [x] = ids.splice(from, 1);
    ids.splice(to, 0, x);
    setBusy(true);
    try {
      await apiFetch("/admin/content/home-sections/order", { method: "PUT", json: { ids } });
      list.reload();
    } catch {
      toast.error(pick("ক্রম বদলানো যায়নি", "Could not change the order"));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Section) {
    setBusy(true);
    try {
      await apiFetch(`/admin/content/home-sections/${s.id}`, { method: "PATCH", json: { enabled: !s.enabled } });
      toast.success(s.enabled ? pick("হোমপেজ থেকে লুকানো হয়েছে", "Hidden from the homepage") : pick("হোমপেজে দেখানো হচ্ছে", "Now shown on the homepage"));
      list.reload();
    } catch {
      toast.error(pick("বদলানো যায়নি", "Could not change it"));
    } finally {
      setBusy(false);
    }
  }

  let body: ReactNode;
  if (list.error) body = <ErrorState error={list.error} onRetry={list.reload} />;
  else if (!list.data) body = <LoadingState />;
  else if (!hasBuiltins)
    body = (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Wand2 className="size-7" aria-hidden />
        </span>
        <div className="max-w-md">
          <p className="text-lg font-semibold text-ink-900">{pick("আপনার হোমপেজ এখন আগের সাজানো ক্রমে চলছে", "Your homepage uses the default layout")}</p>
          <p className="mt-1 text-sm text-ink-500">
            {pick(
              "চালু করলে হোমপেজের প্রতিটা অংশ এখানে দেখাবে। তখন ক্রম বদলাতে, লুকাতে, লেখা বদলাতে আর নতুন ব্যানার বা পণ্যের তালিকা যোগ করতে পারবেন। চালু করার পর সাইট একই রকম দেখাবে।",
              "Turn it on to see every homepage part here. Then you can reorder, hide and re-word them and add banners or product lists. The site looks the same until you change something.",
            )}
          </p>
        </div>
        <Button onClick={() => void setup()} disabled={busy}>
          <Wand2 aria-hidden /> {pick("হোমপেজ বিল্ডার চালু করুন", "Turn on the homepage builder")}
        </Button>
        {sections.length > 0 ? <p className="text-xs text-ink-500">{pick(`আপনার ${digits(sections.length)}টি নিজস্ব সেকশন থাকবে।`, `Your ${sections.length} custom sections are kept.`)}</p> : null}
      </div>
    );
  else
    body = (
      <ol className="space-y-2.5">
        {sections.map((s, i) => {
          const isBuiltin = s.type === "BUILTIN";
          const info = isBuiltin ? BLOCK_INFO[str(s.config.block) as Block] : null;
          const tinfo = !isBuiltin ? TYPE_INFO[s.type as Exclude<SectionType, "BUILTIN">] : null;
          const Icon = tinfo?.icon ?? Sparkles;
          const name = info ? pick(info.bn, info.en) : pick(s.title, s.titleEn || s.title);
          return (
            <li
              key={s.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 transition sm:flex-nowrap sm:p-4",
                s.enabled ? "border-ink-200/70 shadow-[0_1px_2px_rgb(23_22_19/0.04)]" : "border-dashed border-ink-300 bg-ink-50/60 opacity-75",
              )}
            >
              <span className="w-6 shrink-0 text-center text-xs font-bold text-ink-400 tabular-nums">{digits(i + 1)}</span>
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tinfo?.tone ?? "bg-ink-100 text-ink-600")}>
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-ink-900">{name}</p>
                  <StatusBadge tone={isBuiltin ? "neutral" : "info"} label={isBuiltin ? pick("মূল অংশ", "Built-in") : pick(tinfo!.bn, tinfo!.en)} />
                  {!s.enabled ? <StatusBadge tone="warning" label={pick("লুকানো", "Hidden")} /> : null}
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-500">{describe(s, pick)}</p>
              </div>
              <div className="flex w-full items-center justify-end gap-1 border-t border-ink-100 pt-2 sm:ml-auto sm:w-auto sm:border-0 sm:pt-0">
                <Button variant="ghost" size="icon-sm" disabled={busy || i === 0} onClick={() => void move(i, i - 1)} aria-label={pick(`${name} উপরে সরান`, `Move ${name} up`)}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button variant="ghost" size="icon-sm" disabled={busy || i === sections.length - 1} onClick={() => void move(i, i + 1)} aria-label={pick(`${name} নিচে সরান`, `Move ${name} down`)}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => void toggle(s)} aria-label={s.enabled ? pick(`${name} লুকান`, `Hide ${name}`) : pick(`${name} দেখান`, `Show ${name}`)}>
                  {s.enabled ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setEditing({ section: s, type: s.type })}>
                  <Pencil aria-hidden /> {pick("সম্পাদনা", "Edit")}
                </Button>
                {!isBuiltin ? (
                  <Button variant="ghost" size="icon-sm" onClick={() => setToDelete(s)} aria-label={pick(`${name} মুছুন`, `Delete ${name}`)}>
                    <Trash2 className="text-rose-600" aria-hidden />
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    );

  return (
    <>
      <PageHeader
        title={pick("হোমপেজ বিল্ডার", "Homepage builder")}
        description={pick("কোড ছাড়াই হোমপেজের অংশগুলো সাজান, লুকান, লেখা বদলান ও নতুন সেকশন যোগ করুন। পরিবর্তন কয়েক সেকেন্ডে সাইটে দেখাবে।", "Arrange, hide and re-word homepage sections and add new ones, no code needed. Changes appear on the site within seconds.")}
        actions={
          <>
            <Button variant="outline" render={<a href="/" target="_blank" rel="noreferrer" />}>
              <ExternalLink aria-hidden /> {pick("হোমপেজ দেখুন", "View homepage")}
            </Button>
            {hasBuiltins ? (
              <Button onClick={() => setAdding(true)}>
                <Plus aria-hidden /> {pick("সেকশন যোগ করুন", "Add section")}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="min-w-0" title={pick("হোমপেজের অংশ (উপর থেকে নিচে)", "Homepage sections (top to bottom)")}>{body}</Card>
        <div className="space-y-5">
          <Card title={pick("হিরো স্লাইডার", "Hero slider")}>
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-promo-50 text-promo-700">
                <Images className="size-5" aria-hidden />
              </span>
              <p className="text-sm text-ink-600">
                {liveBanners > 0
                  ? pick(`${digits(liveBanners)}টি ব্যানার চালু আছে। হোমপেজের উপরে এগুলো ঘুরে ঘুরে দেখায়।`, `${liveBanners} banners are on. They rotate at the top of the homepage.`)
                  : pick("কোনো ব্যানার চালু নেই, তাই পণ্য থেকে স্বয়ংক্রিয় স্লাইড দেখাচ্ছে।", "No banners are on, so slides are built from your products.")}
              </p>
            </div>
            <Button className="mt-4 w-full" variant="outline" render={<Link href="/admin/content?tab=banners" />}>
              {pick("ব্যানার যোগ / সম্পাদনা", "Add / edit banners")}
            </Button>
          </Card>
          <Card title={pick("টিপস", "Tips")}>
            <ul className="list-disc space-y-1.5 pl-4 text-sm text-ink-600">
              <li>{pick("চোখ আইকনে ক্লিক করে যেকোনো অংশ লুকান বা দেখান।", "Click the eye icon to hide or show any part.")}</li>
              <li>{pick("তীর দিয়ে উপরে-নিচে সরান।", "Use the arrows to move parts up or down.")}</li>
              <li>{pick("প্রতিটা লেখার ইংরেজি ঘর খালি রাখলে ইংরেজি মোডেও বাংলা দেখাবে।", "If an English box is empty, English visitors see the Bangla text.")}</li>
            </ul>
          </Card>
        </div>
      </div>

      {adding ? (
        <AddPicker
          onClose={() => setAdding(false)}
          onPick={(t) => {
            setAdding(false);
            setEditing({ section: null, type: t });
          }}
        />
      ) : null}
      {editing ? (
        <SectionEditor
          key={editing.section?.id ?? editing.type}
          section={editing.section}
          newType={editing.type}
          onClose={(saved) => {
            setEditing(null);
            if (saved) list.reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toDelete !== null}
        title={pick("সেকশনটি মুছবেন?", "Delete this section?")}
        description={toDelete ? pick(`“${toDelete.title}” হোমপেজ থেকে সরে যাবে।`, `“${toDelete.titleEn || toDelete.title}” will be removed from the homepage.`) : ""}
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onOpenChange={(o) => !o && setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/home-sections/${toDelete.id}`, { method: "DELETE" });
          toast.success(pick("সেকশন মুছে ফেলা হয়েছে", "Section deleted"));
          list.reload();
        }}
      />
    </>
  );
}

export function HomepageBuilderScreen() {
  return (
    <RequirePermission anyOf={["content:write"]}>
      <BuilderBody />
    </RequirePermission>
  );
}
