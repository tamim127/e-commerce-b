import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { UpdateSettingsDto } from "./dto/update-settings.dto";
import { SETTING_DEFINITIONS, SETTING_KEYS, coerceSettingValue, defaultSettings, toPublicSiteInfo } from "./settings.registry";
import { SettingsService } from "./settings.service";

const errorsOf = (body: object) =>
  validateSync(plainToInstance(UpdateSettingsDto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

describe("settings registry", () => {
  it("business facts default to empty (no invented facts)", () => {
    const d = defaultSettings();
    for (const key of SETTING_KEYS) {
      const g = SETTING_DEFINITIONS[key].group;
      if (["store", "contact", "social", "seo", "chat"].includes(g)) expect(d[key]).toBe("");
    }
  });

  it("v2 operational settings have the contract defaults", () => {
    const info = toPublicSiteInfo(defaultSettings());
    expect(info.freeDeliveryThreshold).toBe(1500);
    expect(info.welcomeOffer).toEqual(expect.objectContaining({ enabled: true, couponCode: "WELCOME10" }));
    expect(info.chat).toEqual({ messengerUrl: null, whatsappNumber: null, phone: null });
    expect(info.deliveryEstimates).toEqual({ insideDhaka: { minDays: 1, maxDays: 2 }, outsideDhaka: { minDays: 3, maxDays: 5 } });
    expect(info.festivalTheme).toBe("none");
    expect(defaultSettings().highValueOrderThreshold).toBe(10000);
    expect(defaultSettings().lowStockThreshold).toBe(5);
    // private operational keys never reach the storefront
    expect(JSON.stringify(info)).not.toMatch(/highValue|lowStock/);
  });

  it("hides the free-delivery bar for 0/null and the welcome offer without a code", () => {
    expect(toPublicSiteInfo({ ...defaultSettings(), freeDeliveryThreshold: 0 }).freeDeliveryThreshold).toBeNull();
    expect(toPublicSiteInfo({ ...defaultSettings(), freeDeliveryThreshold: null }).freeDeliveryThreshold).toBeNull();
    expect(toPublicSiteInfo({ ...defaultSettings(), welcomeOfferCouponCode: "" }).welcomeOffer.enabled).toBe(false);
    expect(toPublicSiteInfo({ ...defaultSettings(), welcomeOfferEnabled: false }).welcomeOffer.enabled).toBe(false);
  });

  it("public projection turns empty values into null", () => {
    const info = toPublicSiteInfo({ ...defaultSettings(), storeName: "Test Store", socialFacebook: "https://facebook.com/x" });
    expect(info.storeName).toBe("Test Store");
    expect(info.contact.phone).toBeNull();
    expect(info.social.facebook).toBe("https://facebook.com/x");
  });

  it("coerces non-string stored values to the default", () => {
    expect(coerceSettingValue("storeName", 42)).toBe("");
    expect(coerceSettingValue("storeName", "X")).toBe("X");
    expect(coerceSettingValue("lowStockThreshold", 7)).toBe(7);
    expect(coerceSettingValue("lowStockThreshold", "7")).toBe(5);
    expect(coerceSettingValue("freeDeliveryThreshold", null)).toBeNull();
    expect(coerceSettingValue("deliveryInsideDhakaMaxDays", 99)).toBe(2);
    expect(coerceSettingValue("welcomeOfferEnabled", "yes")).toBe(true);
    expect(coerceSettingValue("festivalTheme", "halloween")).toBe("none");
    expect(coerceSettingValue("festivalTheme", "eid")).toBe("eid");
  });
});

describe("UpdateSettingsDto", () => {
  it("accepts empty strings to clear values", () => {
    expect(errorsOf({ contactEmail: "", socialFacebook: "", contactPhone: "" })).toEqual([]);
  });
  it("rejects bad email, url, phone and unknown keys", () => {
    expect(errorsOf({ contactEmail: "nope" })).toContain("contactEmail");
    expect(errorsOf({ socialFacebook: "facebook.com/x" })).toContain("socialFacebook");
    expect(errorsOf({ contactPhone: "call me" })).toContain("contactPhone");
    expect(errorsOf({ hacker: "x" })).toContain("hacker");
  });
  it("accepts media-library og image paths", () => {
    expect(errorsOf({ seoOgImageUrl: "/media/2026/12/a.webp" })).toEqual([]);
  });
  it("validates the v2 settings", () => {
    expect(
      errorsOf({
        chatMessengerUrl: "https://m.me/kroybela",
        chatWhatsappNumber: "+880 1712-345678",
        freeDeliveryThreshold: null,
        festivalTheme: "eid",
        welcomeOfferCouponCode: "welcome10",
      }),
    ).toEqual([]);
    expect(errorsOf({ chatMessengerUrl: "http://m.me/x" })).toContain("chatMessengerUrl");
    expect(errorsOf({ chatWhatsappNumber: "01712345678" })).toContain("chatWhatsappNumber");
    expect(errorsOf({ festivalTheme: "halloween" })).toContain("festivalTheme");
    expect(errorsOf({ freeDeliveryThreshold: -1 })).toContain("freeDeliveryThreshold");
    expect(errorsOf({ lowStockThreshold: null })).toContain("lowStockThreshold");
    expect(errorsOf({ deliveryInsideDhakaMinDays: 1.5 })).toContain("deliveryInsideDhakaMinDays");
    expect(errorsOf({ welcomeOfferEnabled: "true" })).toContain("welcomeOfferEnabled");
    expect(errorsOf({ welcomeOfferCouponCode: "bad code!" })).toContain("welcomeOfferCouponCode");
  });
  it("normalises WhatsApp numbers and coupon codes", () => {
    const dto = plainToInstance(UpdateSettingsDto, { chatWhatsappNumber: "+880 1712-345678", welcomeOfferCouponCode: " welcome10 " });
    expect(dto.chatWhatsappNumber).toBe("8801712345678");
    expect(dto.welcomeOfferCouponCode).toBe("WELCOME10");
  });
});

describe("SettingsService.update", () => {
  function setup(rows: { key: string; value: unknown; updatedAt: Date }[] = []) {
    const prisma = {
      businessSetting: {
        findMany: jest.fn().mockResolvedValue(rows),
        upsert: jest.fn().mockImplementation((x) => x),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const svc = new SettingsService(
      prisma as never,
      audit as never,
      { notify: jest.fn() } as never,
      { invalidateWalletCache: jest.fn() } as never,
    );
    return { svc, prisma, audit };
  }

  it("writes and audits only changed keys", async () => {
    const { svc, prisma, audit } = setup([{ key: "storeName", value: "A", updatedAt: new Date() }]);
    await svc.update({ storeName: "A", tagline: "নতুন" }, { actorId: "u1" });
    expect(prisma.businessSetting.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.businessSetting.upsert.mock.calls[0][0].where).toEqual({ key: "tagline" });
    expect(prisma.businessSetting.upsert.mock.calls[0][0].create.isPublic).toBe(true);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "settings.update", actorId: "u1", entityId: "tagline" }));
  });

  it("stores numbers, booleans and null as JSON values; private keys are not public", async () => {
    const { svc, prisma } = setup();
    await svc.update({ lowStockThreshold: 8, welcomeOfferEnabled: false, freeDeliveryThreshold: null }, { actorId: "u1" });
    const byKey = Object.fromEntries(
      prisma.businessSetting.upsert.mock.calls.map((c: [{ where: { key: string }; create: { value: unknown; isPublic: boolean } }]) => [
        c[0].where.key,
        c[0].create,
      ]),
    );
    expect(byKey.lowStockThreshold).toEqual(expect.objectContaining({ value: 8, isPublic: false }));
    expect(byKey.welcomeOfferEnabled.value).toBe(false);
    expect(byKey.freeDeliveryThreshold.value).not.toBeNull(); // Prisma.JsonNull sentinel
  });

  it("rejects a delivery range whose maximum is below its minimum (merged with stored values)", async () => {
    const { svc, prisma } = setup([{ key: "deliveryOutsideDhakaMinDays", value: 4, updatedAt: new Date() }]);
    await expect(svc.update({ deliveryOutsideDhakaMaxDays: 3 }, { actorId: "u1" })).rejects.toMatchObject({
      fieldErrors: { deliveryOutsideDhakaMaxDays: expect.any(String) },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("does nothing when nothing changed", async () => {
    const { svc, prisma, audit } = setup();
    await svc.update({ storeName: "" }, { actorId: "u1" });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});

describe("order-spam settings (hardening H2)", () => {
  it("have safe defaults: 3 open orders per phone, COD auto-cancel OFF", () => {
    const d = defaultSettings();
    expect(d.orderMaxOpenPerPhone).toBe(3);
    expect(d.codAutoCancelHours).toBeNull();
    expect(JSON.stringify(toPublicSiteInfo(d))).not.toMatch(/orderMaxOpen|codAutoCancel/);
  });
  it("validate their bounds (1-50 open orders, 1-720 hours or null)", () => {
    expect(errorsOf({ orderMaxOpenPerPhone: 3, codAutoCancelHours: null })).toEqual([]);
    expect(errorsOf({ codAutoCancelHours: 48 })).toEqual([]);
    expect(errorsOf({ orderMaxOpenPerPhone: 0 })).toEqual(["orderMaxOpenPerPhone"]);
    expect(errorsOf({ orderMaxOpenPerPhone: 51 })).toEqual(["orderMaxOpenPerPhone"]);
    expect(errorsOf({ orderMaxOpenPerPhone: null })).toEqual(["orderMaxOpenPerPhone"]);
    expect(errorsOf({ codAutoCancelHours: 0 })).toEqual(["codAutoCancelHours"]);
    expect(errorsOf({ codAutoCancelHours: 721 })).toEqual(["codAutoCancelHours"]);
  });
  it("coerces stored junk back to the default", () => {
    expect(coerceSettingValue("orderMaxOpenPerPhone", "many")).toBe(3);
    expect(coerceSettingValue("codAutoCancelHours", "soon")).toBeNull();
    expect(coerceSettingValue("codAutoCancelHours", 24)).toBe(24);
  });
});
