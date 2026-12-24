// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlipCountdown, remainingParts } from "./flip-countdown";

const NOW = new Date("2026-12-24T10:00:00.000Z").getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

const digits = () => Array.from(document.querySelectorAll(".kb-flip-digit")).map((d) => d.textContent).join("");

describe("remainingParts", () => {
  it("splits the remaining time and never goes negative", () => {
    expect(remainingParts(NOW + (26 * 3600 + 5 * 60 + 9) * 1000, NOW)).toMatchObject({ days: 1, hours: 2, minutes: 5, seconds: 9 });
    expect(remainingParts(NOW - 1000, NOW)).toMatchObject({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });
  });
});

describe("FlipCountdown", () => {
  it("shows Bengali digits for h:m:s, ticks every second and has a timer role with a minute-level label", () => {
    render(<FlipCountdown endsAt={NOW + (2 * 3600 + 3 * 60 + 4) * 1000} label="অফার শেষ হতে বাকি" />);
    expect(digits()).toBe("০২০৩০৪");
    const timer = screen.getByRole("timer");
    expect(timer.getAttribute("aria-label")).toBe("অফার শেষ হতে বাকি: ২ ঘণ্টা ৩ মিনিট");
    // Display is floor(remaining): 4 s -> 3 s at +1 s, so 1010 ms in it reads 2.99 s -> 02 (one tick, not two).
    act(() => vi.advanceTimersByTime(1010));
    expect(digits()).toBe("০২০৩০২");
    act(() => vi.advanceTimersByTime(1000));
    expect(digits()).toBe("০২০৩০১");
    expect(screen.queryByText("দিন")).toBeNull();
  });

  it("shows the day unit while at least one day is left (auto)", () => {
    render(<FlipCountdown endsAt={new Date(NOW + 2 * 86400000 + 1000).toISOString()} />);
    expect(screen.getByText("দিন")).toBeTruthy();
    expect(digits().startsWith("০২")).toBe(true);
  });

  it("calls onExpire exactly once and stops at zero", () => {
    const onExpire = vi.fn();
    render(<FlipCountdown endsAt={NOW + 2000} onExpire={onExpire} />);
    act(() => vi.advanceTimersByTime(5000));
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(digits()).toBe("০০০০০০");
  });
});
