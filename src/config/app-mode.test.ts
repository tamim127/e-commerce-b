import { describe, expect, it } from "vitest";
import { resolveAppMode } from "./app-mode";

describe("resolveAppMode (strict)", () => {
  it("accepts exactly demo and production", () => {
    expect(resolveAppMode("demo", "production")).toBe("demo");
    expect(resolveAppMode("production", "development")).toBe("production");
  });

  it("defaults to demo while developing/testing and to production in a production build", () => {
    expect(resolveAppMode(undefined, "development")).toBe("demo");
    expect(resolveAppMode(undefined, "test")).toBe("demo");
    expect(resolveAppMode("", "development")).toBe("demo");
    expect(resolveAppMode(undefined, "production")).toBe("production");
  });

  it.each(["prod", "Production", "PRODUCTION", " production", "production ", "live", "true", "1", "demo "])(
    "a typo (%j) never becomes demo mode: it throws",
    (typo) => {
      expect(() => resolveAppMode(typo, "production")).toThrow(/NEXT_PUBLIC_APP_MODE/);
      expect(() => resolveAppMode(typo, "development")).toThrow(/NEXT_PUBLIC_APP_MODE/);
    },
  );
});
