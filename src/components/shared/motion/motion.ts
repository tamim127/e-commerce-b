import { useEffect, useRef, type RefObject } from "react";

/*
 * Motion pack (A07). Small DOM helpers other components call after a user action. Every effect:
 * - is skipped when the user prefers reduced motion,
 * - runs in a fixed-position, pointer-events:none, aria-hidden layer (no layout shift, nothing focusable),
 * - uses transform/opacity only (compositor-friendly) and cleans up after itself.
 */

export const FLY_DURATION_MS = 650;

/** True when the user asked the OS/browser for less motion (or when there is no window). */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isVisible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

/** Visible cart icon in the header or the mobile bottom bar (`data-cart-target`). */
export function findCartTarget(): Element | null {
  return Array.from(document.querySelectorAll("[data-cart-target]")).find(isVisible) ?? null;
}

/** The image that flies: an explicit `[data-fly-source]`, an image inside `from`, or the largest visible image in <main>. */
function findFlyImage(from?: Element | null): HTMLImageElement | null {
  const explicit = document.querySelector<HTMLElement>("[data-fly-source]");
  const pick = (root: Element | null | undefined) => (root instanceof HTMLImageElement ? root : root?.querySelector("img") ?? null);
  const own = pick(from);
  if (own && isVisible(own)) return own;
  const tagged = pick(explicit);
  if (tagged && isVisible(tagged)) return tagged;
  let best: HTMLImageElement | null = null;
  let bestArea = 0;
  for (const img of Array.from(document.querySelectorAll<HTMLImageElement>("main img"))) {
    if (!isVisible(img)) continue;
    const r = img.getBoundingClientRect();
    if (r.width * r.height > bestArea) {
      best = img;
      bestArea = r.width * r.height;
    }
  }
  return best;
}

let flightEndsAt = 0;

/**
 * Fly a copy of the product image to the visible cart icon, then bounce the cart badge.
 * Call it right after a successful add-to-cart: `flyToCart(event.currentTarget)`.
 * `from` may be the button, the card or the image; without an image a small brand dot flies from `from`.
 * Returns the animation's finished promise (resolves immediately when skipped).
 */
export function flyToCart(from?: Element | null): Promise<void> {
  if (typeof document === "undefined" || prefersReducedMotion()) return Promise.resolve();
  const target = findCartTarget();
  if (!target) return Promise.resolve();
  const img = findFlyImage(from);
  const origin = (img ?? from)?.getBoundingClientRect();
  if (!origin || origin.width === 0) return Promise.resolve();

  const size = Math.min(origin.width, origin.height, img ? 160 : 20);
  const startX = origin.left + origin.width / 2 - size / 2;
  const startY = origin.top + origin.height / 2 - size / 2;
  const t = target.getBoundingClientRect();
  const dx = t.left + t.width / 2 - (startX + size / 2);
  const dy = t.top + t.height / 2 - (startY + size / 2);

  const flyer = document.createElement(img ? "img" : "span");
  if (flyer instanceof HTMLImageElement && img) {
    flyer.src = img.currentSrc || img.src;
    flyer.alt = "";
    flyer.decoding = "async";
  }
  flyer.setAttribute("aria-hidden", "true");
  flyer.className = "kb-flyer";
  Object.assign(flyer.style, { left: `${startX}px`, top: `${startY}px`, width: `${size}px`, height: `${size}px` });
  document.body.appendChild(flyer);

  flightEndsAt = performance.now() + FLY_DURATION_MS;
  const animation = flyer.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 0.95 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.3 - 60}px) scale(0.6)`, opacity: 0.9, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.12)`, opacity: 0.4 },
    ],
    { duration: FLY_DURATION_MS, easing: "cubic-bezier(0.5, 0, 0.3, 1)" },
  );
  return animation.finished
    .catch(() => undefined)
    .then(() => {
      flyer.remove();
      bumpElement(target);
    });
}

/** Restart a one-shot CSS animation class on an element (default: the cart/badge bounce). */
export function bumpElement(el: Element | null | undefined, className = "kb-bump"): void {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove(className);
  // Force a style flush so the animation restarts when the class is added again.
  void (el as HTMLElement).offsetWidth;
  el.classList.add(className);
  el.addEventListener("animationend", () => el.classList.remove(className), { once: true });
}

/**
 * Bounce the element `ref.current.querySelector(selector)` whenever `value` grows (e.g. the cart count badge).
 * The first value seen after `enabled` turns true (hydration) is only recorded, so pages do not bounce on load.
 * While a fly-to-cart flight is in the air the bounce waits for it to land.
 */
export function useBumpOnIncrease(ref: RefObject<Element | null>, value: number, enabled: boolean, selector = "[data-count-badge]"): void {
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const before = previous.current;
    previous.current = value;
    if (before === null || value <= before) return;
    const delay = Math.max(0, flightEndsAt - performance.now());
    const id = window.setTimeout(() => bumpElement(ref.current?.querySelector(selector) ?? null), delay);
    return () => window.clearTimeout(id);
  }, [ref, value, enabled, selector]);
}

/** Heart "burst" on the wishlist button that was just switched on. */
export function burstHeart(button: Element | null | undefined): void {
  bumpElement(button, "kb-heart-burst");
}

const CONFETTI_COLORS = ["#0c7d58", "#1a9b6f", "#e8651c", "#f58a54", "#f2c14e", "#ffffff"];

/** A short confetti burst from the top centre of the viewport (about 60 small DOM pieces, removed after ~1.8 s). */
export function fireConfetti(pieces = 60): void {
  if (typeof document === "undefined" || prefersReducedMotion()) return;
  const layer = document.createElement("div");
  layer.className = "kb-confetti";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  const width = window.innerWidth;
  const animations: Promise<unknown>[] = [];
  for (let i = 0; i < pieces; i++) {
    const piece = document.createElement("span");
    const x = width / 2 + (Math.random() - 0.5) * Math.min(width, 520) * 0.4;
    piece.style.left = `${x}px`;
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    if (i % 3 === 0) piece.style.borderRadius = "50%";
    layer.appendChild(piece);
    const angle = (Math.random() - 0.5) * Math.PI * 0.9;
    const distance = 220 + Math.random() * 360;
    const dx = Math.sin(angle) * distance;
    const dy = window.innerHeight * (0.45 + Math.random() * 0.5);
    const spin = (Math.random() - 0.5) * 1080;
    animations.push(
      piece
        .animate(
          [
            { transform: "translate(0, -10px) rotate(0deg)", opacity: 1 },
            { transform: `translate(${dx * 0.7}px, ${dy * 0.25}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.3 },
            { transform: `translate(${dx}px, ${dy}px) rotate(${spin}deg)`, opacity: 0 },
          ],
          { duration: 1300 + Math.random() * 500, easing: "cubic-bezier(0.2, 0.6, 0.4, 1)", delay: Math.random() * 120 },
        )
        .finished.catch(() => undefined),
    );
  }
  void Promise.all(animations).then(() => layer.remove());
}
