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

import { FANOUT_HEADER, siblingWorkerPorts } from "./revalidate";

describe("worker fan-out", () => {
  it("returns the other workers' ports", () => {
    expect(siblingWorkerPorts({ KB_WORKER_INDEX: "0", KB_WORKER_PORTS: "3001,3002,3003" }, false)).toEqual([3002, 3003]);
    expect(siblingWorkerPorts({ KB_WORKER_INDEX: "2", KB_WORKER_PORTS: "3001,3002,3003" }, false)).toEqual([3001, 3002]);
  });
  it("does nothing without the launcher, with one worker, with bad values, or for a fan-out request itself", () => {
    expect(siblingWorkerPorts({}, false)).toEqual([]);
    expect(siblingWorkerPorts({ KB_WORKER_INDEX: "0", KB_WORKER_PORTS: "3001" }, false)).toEqual([]);
    expect(siblingWorkerPorts({ KB_WORKER_INDEX: "0", KB_WORKER_PORTS: "3001,abc" }, false)).toEqual([]);
    expect(siblingWorkerPorts({ KB_WORKER_INDEX: "0", KB_WORKER_PORTS: "3001,99999" }, false)).toEqual([]);
    expect(siblingWorkerPorts({ KB_WORKER_INDEX: "0", KB_WORKER_PORTS: "3001,3002" }, true)).toEqual([]);
    expect(FANOUT_HEADER).toBe("x-kb-fanout");
  });
});
