import type { Request } from "express";
import { isInternalCatalogueRequest, routeTemplate, secretMatches } from "./internal-caller";

const SECRET = "s".repeat(40);
const req = (over: Partial<Record<string, unknown>> = {}, headers: Record<string, string> = {}) =>
  ({
    method: "GET",
    baseUrl: "",
    route: { path: "/api/v1/products/:slug" },
    headers: { "x-internal-caller": SECRET, ...headers },
    ...over,
  }) as unknown as Request;

describe("internal caller (D15)", () => {
  it("secretMatches is exact and fails closed", () => {
    expect(secretMatches(SECRET, SECRET)).toBe(true);
    expect(secretMatches(`${SECRET}x`, SECRET)).toBe(false);
    expect(secretMatches("", SECRET)).toBe(false);
    expect(secretMatches(["a"], SECRET)).toBe(false);
    expect(secretMatches(SECRET, undefined)).toBe(false);
  });

  it("routeTemplate strips the api prefix", () => {
    expect(routeTemplate(req())).toBe("/products/:slug");
    expect(routeTemplate({ route: undefined, baseUrl: "" } as unknown as Request)).toBeUndefined();
  });

  it("requires secret, public handler, GET/HEAD, allowlisted route and no XFF", () => {
    expect(isInternalCatalogueRequest(req(), SECRET, true)).toBe(true);
    expect(isInternalCatalogueRequest(req({ method: "HEAD" }), SECRET, true)).toBe(true);
    expect(isInternalCatalogueRequest(req(), undefined, true)).toBe(false);
    expect(isInternalCatalogueRequest(req(), SECRET, false)).toBe(false);
    expect(isInternalCatalogueRequest(req({ method: "POST" }), SECRET, true)).toBe(false);
    expect(isInternalCatalogueRequest(req({ route: { path: "/api/v1/auth/login" } }), SECRET, true)).toBe(false);
    expect(isInternalCatalogueRequest(req({ route: { path: "/api/v1/orders/:orderNumber" } }), SECRET, true)).toBe(false);
    expect(isInternalCatalogueRequest(req({}, { "x-forwarded-for": "203.0.113.1" }), SECRET, true)).toBe(false);
    expect(isInternalCatalogueRequest(req({}, { "x-internal-caller": "wrong" }), SECRET, true)).toBe(false);
  });
});
