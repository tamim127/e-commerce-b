import { describe, expect, it } from "vitest";
import { DEFAULT_DELIVERY_ESTIMATES, mapSiteFeatures } from "./mappers";

describe("mapSiteFeatures", () => {
  it("hides every v2 feature when the API sends nothing", () => {
    const f = mapSiteFeatures(undefined);
    expect(f.freeDeliveryThreshold).toBeNull();
    expect(f.welcomeOffer.enabled).toBe(false);
    expect(f.chat).toEqual({
      messengerUrl: null,
      whatsappNumber: null,
      phone: null,
    });
    expect(f.deliveryEstimates).toEqual(DEFAULT_DELIVERY_ESTIMATES);
    expect(f.festivalTheme).toBe("none");
  });

  it("welcome offer needs both the switch and a coupon code", () => {
    expect(
      mapSiteFeatures({
        welcomeOffer: { enabled: true, couponCode: null },
      } as never).welcomeOffer.enabled,
    ).toBe(false);
    const on = mapSiteFeatures({
      welcomeOffer: { enabled: true, couponCode: " welcome10 " },
    } as never);
    expect(on.welcomeOffer).toMatchObject({
      enabled: true,
      couponCode: "WELCOME10",
    });
  });

  it("chat links: https only, WhatsApp needs at least 10 digits", () => {
    const f = mapSiteFeatures({
      chat: {
        messengerUrl: "http://m.me/kroybela",
        whatsappNumber: "+880 1711-000000",
        phone: " 01711000000 ",
      },
    } as never);
    expect(f.chat.messengerUrl).toBeNull();
    expect(f.chat.whatsappNumber).toBe("8801711000000");
    expect(f.chat.phone).toBe("01711000000");
    expect(
      mapSiteFeatures({
        chat: { messengerUrl: "https://m.me/kroybela", whatsappNumber: "123" },
      } as never).chat,
    ).toMatchObject({
      messengerUrl: "https://m.me/kroybela",
      whatsappNumber: null,
    });
  });

  it("uses a valid delivery window and falls back when it is inverted", () => {
    const f = mapSiteFeatures({
      deliveryEstimates: {
        insideDhaka: { minDays: 2, maxDays: 1 },
        outsideDhaka: { minDays: 4, maxDays: 6 },
      },
    } as never);
    expect(f.deliveryEstimates.insideDhaka).toEqual(
      DEFAULT_DELIVERY_ESTIMATES.insideDhaka,
    );
    expect(f.deliveryEstimates.outsideDhaka).toEqual({
      minDays: 4,
      maxDays: 6,
    });
  });

  it("only known festival themes apply", () => {
    expect(
      mapSiteFeatures({ festivalTheme: "eid" } as never).festivalTheme,
    ).toBe("eid");
    expect(
      mapSiteFeatures({ festivalTheme: "halloween" } as never).festivalTheme,
    ).toBe("none");
  });

  it("free delivery threshold: positive number or off", () => {
    expect(
      mapSiteFeatures({ freeDeliveryThreshold: 1500 } as never)
        .freeDeliveryThreshold,
    ).toBe(1500);
    expect(
      mapSiteFeatures({ freeDeliveryThreshold: 0 } as never)
        .freeDeliveryThreshold,
    ).toBeNull();
  });
});
