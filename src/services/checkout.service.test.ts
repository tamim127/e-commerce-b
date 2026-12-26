// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createAttemptKeys, readOrderToken, rememberOrderToken, safeRedirectUrl } from "./checkout.service";

describe("checkout attempt keys", () => {
  it("reuses the key for the same payload and renews it when the payload changes", () => {
    const keys = createAttemptKeys();
    const a = keys.keyFor({ x: 1 });
    expect(keys.keyFor({ x: 1 })).toBe(a);
    const b = keys.keyFor({ x: 2 });
    expect(b).not.toBe(a);
    keys.reset();
    expect(keys.keyFor({ x: 2 })).not.toBe(b);
  });
});

describe("payment redirects", () => {
  it("follows only relative or http(s) URLs", () => {
    expect(safeRedirectUrl("/api/v1/payments/sandbox/abc")).toBe("/api/v1/payments/sandbox/abc");
    expect(safeRedirectUrl("https://sandbox.example.test/pay")).toBe("https://sandbox.example.test/pay");
    expect(safeRedirectUrl("javascript:alert(1)")).toBeNull();
    expect(safeRedirectUrl("//evil.example")).toBeNull();
    expect(safeRedirectUrl(null)).toBeNull();
  });
});

describe("guest order token", () => {
  it("is kept in sessionStorage only", () => {
    rememberOrderToken("KB-1", "tok");
    expect(readOrderToken("KB-1")).toBe("tok");
    expect(localStorage.length).toBe(0);
  });
});
