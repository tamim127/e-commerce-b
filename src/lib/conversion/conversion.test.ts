import { describe, expect, it } from "vitest";
import { chatChannels, isChatVisibleOn } from "./chat";
import { festivalStyle } from "./festival";
import { freeDeliveryProgress } from "./free-delivery";
import { estimateDelivery } from "./delivery-estimate";
import { markShown, readLastShown, shouldShowWelcomeOffer, WELCOME_OFFER_STORAGE_KEY, type WelcomeOfferContext } from "./welcome-offer";
import { cleanTranscript, readTranscript } from "./voice-search";
import { DEFAULT_DELIVERY_ESTIMATES } from "@/lib/api/features-a12";

const DAY = 24 * 60 * 60 * 1000;

describe("freeDeliveryProgress", () => {
  it("is off without a threshold and empty at zero", () => {
    expect(freeDeliveryProgress(500, null).state).toBe("off");
    expect(freeDeliveryProgress(0, 1500)).toMatchObject({ state: "empty", remaining: 1500, percent: 0 });
  });

  it("reports the remaining amount rounded up and never shows 100% before the threshold", () => {
    expect(freeDeliveryProgress(1000.2, 1500)).toMatchObject({ state: "progress", remaining: 500, percent: 66 });
    expect(freeDeliveryProgress(1499.9, 1500)).toMatchObject({ state: "progress", remaining: 1, percent: 99 });
  });

  it("unlocks at the threshold", () => {
    expect(freeDeliveryProgress(1500, 1500)).toMatchObject({ state: "unlocked", remaining: 0, percent: 100 });
  });
});

describe("welcome offer rules", () => {
  const base: WelcomeOfferContext = { pathname: "/", enabled: true, couponCode: "WELCOME10", signedIn: false, lastShownAt: null, now: 10 * DAY };

  it("shows once to a guest on the home page", () => {
    expect(shouldShowWelcomeOffer(base)).toBe(true);
  });

  it("never shows to signed-in customers, on disabled offers, or on focused flows", () => {
    expect(shouldShowWelcomeOffer({ ...base, signedIn: true })).toBe(false);
    expect(shouldShowWelcomeOffer({ ...base, enabled: false })).toBe(false);
    expect(shouldShowWelcomeOffer({ ...base, couponCode: null })).toBe(false);
    for (const pathname of ["/checkout", "/checkout/success", "/cart", "/wishlist", "/account/orders", "/admin", "/login", "/register", "/product/x", "/category/x", "/search"]) {
      expect(shouldShowWelcomeOffer({ ...base, pathname })).toBe(false);
    }
  });

  it("respects the 7-day frequency cap", () => {
    expect(shouldShowWelcomeOffer({ ...base, lastShownAt: base.now - 2 * DAY })).toBe(false);
    expect(shouldShowWelcomeOffer({ ...base, lastShownAt: base.now - 7 * DAY })).toBe(true);
  });

  it("stores and reads the last shown time, tolerating broken storage", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(readLastShown(storage)).toBeNull();
    expect(markShown(storage, 1234)).toBe(true);
    expect(data.get(WELCOME_OFFER_STORAGE_KEY)).toBe("1234");
    expect(readLastShown(storage)).toBe(1234);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLastShown(broken)).toBeNull();
    expect(markShown(broken, 1)).toBe(false);
  });
});

describe("chat channels", () => {
  it("returns nothing when no channel is configured", () => {
    expect(chatChannels({ messengerUrl: null, whatsappNumber: null, phone: null })).toEqual([]);
  });

  it("builds WhatsApp click-to-chat with an encoded greeting and a tel link", () => {
    const channels = chatChannels({ messengerUrl: "https://m.me/kroybela", whatsappNumber: "8801700000000", phone: "+8801700000000" }, "https://shop.example/p/a");
    expect(channels.map((c) => c.id)).toEqual(["messenger", "whatsapp", "phone"]);
    expect(channels[1].href.startsWith("https://wa.me/8801700000000?text=")).toBe(true);
    expect(decodeURIComponent(channels[1].href)).toContain("https://shop.example/p/a");
    expect(channels[2]).toMatchObject({ href: "tel:+8801700000000", external: false });
  });

  it("hides the chat on checkout and sign-in pages", () => {
    expect(isChatVisibleOn("/")).toBe(true);
    expect(isChatVisibleOn("/checkout")).toBe(false);
    expect(isChatVisibleOn("/login")).toBe(false);
    expect(isChatVisibleOn("/loginx")).toBe(true);
  });
});

describe("festival style", () => {
  it("has no decoration for the none theme", () => {
    expect(festivalStyle("none")).toBeNull();
    expect(festivalStyle("eid")?.greeting).toBe("ঈদ মোবারক");
  });
});

describe("delivery estimate", () => {
  it("uses the inside-Dhaka range for Dhaka and the outside range elsewhere", () => {
    const now = new Date("2026-12-24T06:00:00Z");
    expect(estimateDelivery("ঢাকা", DEFAULT_DELIVERY_ESTIMATES, now).zone).toBe("insideDhaka");
    expect(estimateDelivery("চট্টগ্রাম", DEFAULT_DELIVERY_ESTIMATES, now).zone).toBe("outsideDhaka");
  });
});

describe("voice transcript", () => {
  it("reads final and interim results and cleans the text", () => {
    const results = [[{ transcript: " পাঞ্জাবি  " }] as never];
    (results[0] as unknown as { isFinal: boolean }).isFinal = true;
    expect(readTranscript(results as never)).toEqual({ text: cleanTranscript(" পাঞ্জাবি  "), final: true });
  });
});
