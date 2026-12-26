import { afterEach, describe, expect, it, vi } from "vitest";
import { createBreaker } from "@/lib/circuit-breaker";

afterEach(() => vi.useRealTimers());

describe("createBreaker (BUG-036)", () => {
  it("passes results through while closed", async () => {
    const breaker = createBreaker({ cooldownMs: 1000 });
    await expect(breaker.run(async () => 42)).resolves.toBe(42);
    expect(breaker.isOpen).toBe(false);
  });

  it("opens after a failure and stops calling the source", async () => {
    vi.useFakeTimers();
    const breaker = createBreaker({ cooldownMs: 1000 });
    const source = vi.fn().mockRejectedValue(new Error("down"));
    await expect(breaker.run(source)).rejects.toThrow("down");
    await expect(breaker.run(source)).rejects.toThrow("down");
    await expect(breaker.run(source)).rejects.toThrow("down");
    expect(source).toHaveBeenCalledTimes(1);
    expect(breaker.isOpen).toBe(true);
  });

  it("closes again after the cooldown", async () => {
    vi.useFakeTimers();
    const breaker = createBreaker({ cooldownMs: 1000 });
    const source = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue("ok");
    await expect(breaker.run(source)).rejects.toThrow();
    vi.advanceTimersByTime(1001);
    expect(breaker.isOpen).toBe(false);
    await expect(breaker.run(source)).resolves.toBe("ok");
    expect(source).toHaveBeenCalledTimes(2);
  });

  it("reports the failure once through onOpen", async () => {
    vi.useFakeTimers();
    const onOpen = vi.fn();
    const breaker = createBreaker({ cooldownMs: 1000, onOpen });
    await expect(breaker.run(async () => { throw new Error("x"); })).rejects.toThrow();
    await expect(breaker.run(async () => 1)).rejects.toThrow();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
