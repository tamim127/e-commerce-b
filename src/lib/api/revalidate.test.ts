import { describe, expect, it } from "vitest";
import { isAllowedTag, readSecret, secretMatches } from "./revalidate";

describe("revalidation guard", () => {
  it("accepts only known tags", () => {
    for (const tag of ["catalog", "products", "categories", "brands", "reviews", "campaigns", "content", "product:panjabi-01", "reviews:x.y", "category:men"]) expect(isAllowedTag(tag)).toBe(true);
    for (const tag of ["", "admin", "product:", "product:../x", "user:1", 5, null, "x".repeat(300)]) expect(isAllowedTag(tag)).toBe(false);
  });
  it("compares secrets exactly", () => {
    expect(secretMatches("a-long-secret-value", "a-long-secret-value")).toBe(true);
    expect(secretMatches("a-long-secret-valuE", "a-long-secret-value")).toBe(false);
    expect(secretMatches("short", "a-long-secret-value")).toBe(false);
    expect(secretMatches(null, "a-long-secret-value")).toBe(false);
  });
  it("reads a bearer token or the custom header", () => {
    expect(readSecret(new Headers({ authorization: "Bearer abc" }))).toBe("abc");
    expect(readSecret(new Headers({ "x-revalidate-secret": "def" }))).toBe("def");
    expect(readSecret(new Headers())).toBeNull();
  });
});
