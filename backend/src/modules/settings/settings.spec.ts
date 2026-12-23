import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { UpdateSettingsDto } from "./dto/update-settings.dto";
import { SETTING_KEYS, coerceSettingValue, defaultSettings, toPublicSiteInfo } from "./settings.registry";
import { SettingsService } from "./settings.service";

const errorsOf = (body: object) =>
  validateSync(plainToInstance(UpdateSettingsDto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

describe("settings registry", () => {
  it("defaults are all empty (no invented business facts)", () => {
    const d = defaultSettings();
    for (const key of SETTING_KEYS) expect(d[key]).toBe("");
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
    const svc = new SettingsService(prisma as never, audit as never);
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

  it("does nothing when nothing changed", async () => {
    const { svc, prisma, audit } = setup();
    await svc.update({ storeName: "" }, { actorId: "u1" });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
