import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { toBanner, toSection } from "./content-block.mapper";
import { CreateBannerDto, CreatePageDto } from "./dto/content.dto";
import { isBannerLive, normaliseHomeSectionConfig } from "./home-section-config";

const props = <T extends object>(cls: new () => T, body: object) =>
  validateSync(plainToInstance(cls, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

describe("home section config", () => {
  it("normalises PRODUCT_LIST and applies a default limit", () => {
    expect(normaliseHomeSectionConfig("PRODUCT_LIST", { source: "new", junk: 1 })).toEqual({ source: "new", limit: 8 });
  });
  it("requires a category slug for source=category and product ids for manual", () => {
    expect(() => normaliseHomeSectionConfig("PRODUCT_LIST", { source: "category" })).toThrow(
      expect.objectContaining({ code: "VALIDATION_FAILED" }),
    );
    expect(() => normaliseHomeSectionConfig("PRODUCT_LIST", { source: "manual", productIds: ["x"] })).toThrow();
    expect(
      normaliseHomeSectionConfig("PRODUCT_LIST", { source: "manual", productIds: ["3f2504e0-4f89-11d3-9a0c-0305e82c3301"], limit: 4 }),
    ).toEqual({ source: "manual", productIds: ["3f2504e0-4f89-11d3-9a0c-0305e82c3301"], limit: 4 });
  });
  it("rejects out-of-range limits and empty rich text", () => {
    expect(() => normaliseHomeSectionConfig("CATEGORY_GRID", { limit: 0 })).toThrow();
    expect(() => normaliseHomeSectionConfig("RICH_TEXT", { body: "  " })).toThrow();
    expect(normaliseHomeSectionConfig("RICH_TEXT", { body: " হ্যালো " })).toEqual({ body: "হ্যালো", bodyEn: null });
    expect(normaliseHomeSectionConfig("RICH_TEXT", { body: "হ্যালো", bodyEn: " Hello " })).toEqual({ body: "হ্যালো", bodyEn: "Hello" });
  });
  it("validates built-in blocks and their trust items", () => {
    expect(() => normaliseHomeSectionConfig("BUILTIN", { block: "nope" })).toThrow();
    expect(normaliseHomeSectionConfig("BUILTIN", { block: "newsletter", heading: " খবর পান ", headingEn: "", junk: 1 })).toEqual({
      block: "newsletter",
      heading: "খবর পান",
      headingEn: null,
      body: null,
      bodyEn: null,
      items: [],
    });
    const trust = normaliseHomeSectionConfig("BUILTIN", {
      block: "trust",
      items: [{ icon: "unknown", title: "দ্রুত ডেলিভারি", titleEn: "Fast delivery" }],
    });
    expect(trust).toMatchObject({ items: [{ icon: "star", title: "দ্রুত ডেলিভারি", titleEn: "Fast delivery", text: null, textEn: null }] });
    expect(() => normaliseHomeSectionConfig("BUILTIN", { block: "trust", items: [{ icon: "truck" }] })).toThrow();
  });
  it("validates promo banners: image required, safe link, defaults for layout", () => {
    expect(() => normaliseHomeSectionConfig("PROMO_BANNER", {})).toThrow();
    expect(() => normaliseHomeSectionConfig("PROMO_BANNER", { imageUrl: "/media/a.webp", linkUrl: "javascript:alert(1)" })).toThrow();
    expect(normaliseHomeSectionConfig("PROMO_BANNER", { imageUrl: "/media/a.webp", linkUrl: "/sale", heading: "অফার" })).toMatchObject({
      imageUrl: "/media/a.webp",
      linkUrl: "/sale",
      heading: "অফার",
      align: "left",
      theme: "dark",
    });
  });
});

describe("isBannerLive", () => {
  const now = new Date("2026-12-23T00:00:00Z");
  it("respects active flag and the time window", () => {
    expect(isBannerLive({ active: true, startsAt: null, endsAt: null }, now)).toBe(true);
    expect(isBannerLive({ active: false, startsAt: null, endsAt: null }, now)).toBe(false);
    expect(isBannerLive({ active: true, startsAt: new Date("2026-12-24T00:00:00Z"), endsAt: null }, now)).toBe(false);
    expect(isBannerLive({ active: true, startsAt: null, endsAt: now }, now)).toBe(false);
  });
});

describe("content DTOs", () => {
  it("page slug must be kebab-case", () => {
    expect(props(CreatePageDto, { slug: "Return Policy", title: "T", body: "" })).toContain("slug");
    expect(props(CreatePageDto, { slug: "return-policy", title: "T", body: "x", status: "PUBLISHED" })).toEqual([]);
  });
  it("banner image must be a media path or http(s) URL and link must be internal or http(s)", () => {
    const base = { title: "T", altText: "A", imageUrl: "/media/a.webp" };
    expect(props(CreateBannerDto, base)).toEqual([]);
    expect(props(CreateBannerDto, { ...base, imageUrl: "javascript:alert(1)" })).toContain("imageUrl");
    expect(props(CreateBannerDto, { ...base, linkUrl: "//evil.example" })).toContain("linkUrl");
    expect(props(CreateBannerDto, { ...base, linkUrl: "/category/x" })).toEqual([]);
  });
});

describe("content block mapper", () => {
  const row = {
    id: "id1",
    key: "home.section.new-arrivals",
    type: "HOME_SECTION",
    title: "নতুন",
    data: { subtitle: null, sectionType: "PRODUCT_LIST", config: { source: "new", limit: 8 } },
    isActive: true,
    position: 2,
    startsAt: null,
    endsAt: null,
    createdAt: new Date("2026-12-23T00:00:00Z"),
    updatedAt: new Date("2026-12-23T00:00:00Z"),
  };
  it("strips the key prefix for sections", () => {
    expect(toSection(row)).toMatchObject({ key: "new-arrivals", type: "PRODUCT_LIST", enabled: true, position: 2 });
  });
  it("maps banner data with safe fallbacks", () => {
    expect(toBanner({ ...row, key: "hero.x", type: "HERO_BANNER", data: { imageUrl: "/media/a.webp" } })).toMatchObject({
      imageUrl: "/media/a.webp",
      altText: "নতুন",
      linkUrl: null,
      active: true,
    });
  });
});
