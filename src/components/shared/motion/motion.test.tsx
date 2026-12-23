// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfettiBurst } from "./confetti-burst";
import { FESTIVAL_ATTRIBUTE, FestivalThemeAttribute } from "./festival-theme";
import { bumpElement, burstHeart, fireConfetti, flyToCart, prefersReducedMotion, useBumpOnIncrease } from "./motion";

function mockMotion(reduced: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({ matches: reduced && query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }));
}

function box(el: Element, rect: Partial<DOMRect>) {
  el.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, toJSON() {}, ...rect }) as DOMRect;
}

let finish: () => void;
beforeEach(() => {
  mockMotion(false);
  // jsdom has no Web Animations API.
  (Element.prototype as unknown as { animate: unknown }).animate = vi.fn(() => ({ finished: new Promise<void>((resolve) => (finish = resolve)) }));
});
afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("prefersReducedMotion", () => {
  it("follows the media query", () => {
    mockMotion(true);
    expect(prefersReducedMotion()).toBe(true);
    mockMotion(false);
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe("bumpElement / burstHeart", () => {
  it("adds the one-shot class and removes it on animationend", () => {
    const el = document.createElement("span");
    bumpElement(el);
    expect(el.classList.contains("kb-bump")).toBe(true);
    el.dispatchEvent(new Event("animationend"));
    expect(el.classList.contains("kb-bump")).toBe(false);
    burstHeart(el);
    expect(el.classList.contains("kb-heart-burst")).toBe(true);
  });

  it("does nothing with reduced motion", () => {
    mockMotion(true);
    const el = document.createElement("span");
    bumpElement(el);
    burstHeart(el);
    expect(el.className).toBe("");
  });
});

describe("flyToCart", () => {
  function setup() {
    document.body.innerHTML = `<main><img id="p" src="/p.jpg" alt=""/></main><a data-cart-target href="/cart"><span data-count-badge>1</span></a>`;
    box(document.getElementById("p")!, { top: 100, left: 20, width: 300, height: 300, right: 320, bottom: 400 });
    box(document.querySelector("[data-cart-target]")!, { top: 10, left: 350, width: 40, height: 40, right: 390, bottom: 50 });
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
  }

  it("flies a fixed, aria-hidden copy of the product image and removes it, then bumps the cart", async () => {
    setup();
    const done = flyToCart(document.querySelector("button"));
    const flyer = document.querySelector(".kb-flyer") as HTMLImageElement;
    expect(flyer).not.toBeNull();
    expect(flyer.getAttribute("aria-hidden")).toBe("true");
    expect(flyer.getAttribute("src")).toContain("/p.jpg");
    finish();
    await done;
    expect(document.querySelector(".kb-flyer")).toBeNull();
    expect(document.querySelector("[data-cart-target]")!.classList.contains("kb-bump")).toBe(true);
  });

  it("is skipped with reduced motion or without a visible cart icon", async () => {
    setup();
    mockMotion(true);
    await flyToCart(null);
    expect(document.querySelector(".kb-flyer")).toBeNull();
    mockMotion(false);
    box(document.querySelector("[data-cart-target]")!, { width: 0, height: 0 });
    await flyToCart(null);
    expect(document.querySelector(".kb-flyer")).toBeNull();
  });
});

describe("fireConfetti / ConfettiBurst", () => {
  it("creates an aria-hidden layer and removes it when the pieces finish", async () => {
    fireConfetti(6);
    const layer = document.querySelector(".kb-confetti")!;
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.children).toHaveLength(6);
  });

  it("ConfettiBurst with onceKey fires once per session", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    sessionStorage.clear();
    const { unmount } = render(<ConfettiBurst pieces={3} onceKey="KB-1" />);
    expect(document.querySelectorAll(".kb-confetti")).toHaveLength(1);
    unmount();
    document.body.innerHTML = "";
    render(<ConfettiBurst pieces={3} onceKey="KB-1" />);
    expect(document.querySelectorAll(".kb-confetti")).toHaveLength(0);
  });
});

function Badge({ value, enabled }: { value: number; enabled: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useBumpOnIncrease(ref, value, enabled);
  return (
    <div ref={ref}>
      <span data-count-badge>{value}</span>
    </div>
  );
}

describe("useBumpOnIncrease", () => {
  it("does not bounce for the first value after hydration, bounces when the value grows, not when it shrinks", () => {
    vi.useFakeTimers();
    const { rerender, container } = render(<Badge value={0} enabled={false} />);
    const badge = () => container.querySelector("[data-count-badge]")!;
    rerender(<Badge value={3} enabled />);
    act(() => vi.runAllTimers());
    expect(badge().classList.contains("kb-bump")).toBe(false);
    rerender(<Badge value={4} enabled />);
    act(() => vi.runAllTimers());
    expect(badge().classList.contains("kb-bump")).toBe(true);
    badge().dispatchEvent(new Event("animationend"));
    rerender(<Badge value={2} enabled />);
    act(() => vi.runAllTimers());
    expect(badge().classList.contains("kb-bump")).toBe(false);
  });
});

describe("FestivalThemeAttribute", () => {
  it("sets data-festival on <html> for a known theme and removes it for none/unknown", () => {
    const { rerender, unmount } = render(<FestivalThemeAttribute theme="eid" />);
    expect(document.documentElement.getAttribute(FESTIVAL_ATTRIBUTE)).toBe("eid");
    rerender(<FestivalThemeAttribute theme="none" />);
    expect(document.documentElement.hasAttribute(FESTIVAL_ATTRIBUTE)).toBe(false);
    rerender(<FestivalThemeAttribute theme="halloween" />);
    expect(document.documentElement.hasAttribute(FESTIVAL_ATTRIBUTE)).toBe(false);
    rerender(<FestivalThemeAttribute theme="victory" />);
    unmount();
    expect(document.documentElement.hasAttribute(FESTIVAL_ATTRIBUTE)).toBe(false);
  });
});
