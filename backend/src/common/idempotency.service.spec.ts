import type { Request } from "express";
import { AppError } from "./contracts";
import { canonicalJson, hashRequest, requireIdempotencyKey } from "./idempotency.service";

describe("idempotency helpers", () => {
  it("canonicalJson sorts keys and drops undefined", () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: [2, 1] } })).toBe('{"a":{"c":[2,1]},"b":1}');
    expect(canonicalJson(null)).toBe("null");
  });

  it("hashRequest is stable across key order and differs on content", () => {
    expect(hashRequest({ a: 1, b: 2 })).toBe(hashRequest({ b: 2, a: 1 }));
    expect(hashRequest({ a: 1 })).not.toBe(hashRequest({ a: 2 }));
    expect(hashRequest({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });

  const req = (key?: string) => ({ headers: key === undefined ? {} : { "idempotency-key": key } }) as unknown as Request;

  it("requireIdempotencyKey accepts UUIDs", () => {
    expect(requireIdempotencyKey(req("6f1c2b4e-8f0a-4c7e-9a51-2d3c4b5a6f70"))).toBe("6f1c2b4e-8f0a-4c7e-9a51-2d3c4b5a6f70");
  });

  it.each([undefined, "", "short", "has space in it", "x".repeat(129)])("requireIdempotencyKey rejects %p", (key) => {
    expect(() => requireIdempotencyKey(req(key))).toThrow(AppError);
  });
});
