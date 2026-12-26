import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encodeQr, qrSvgPath } from "./qr";

/** sha256 of the module rows ("1" dark, "0" light, "\n" between rows). */
const hash = (modules: boolean[][]) =>
  createHash("sha256")
    .update(
      modules.map((row) => row.map((d) => (d ? "1" : "0")).join("")).join("\n"),
    )
    .digest("hex");

// Reference matrices from an independent encoder (qrcode-generator, level M, UTF-8 bytes), checked when the
// encoder was written. Each entry pins the mask the reference matrix matched.
const REFERENCE: Array<{
  text: string;
  mask: number;
  size: number;
  sha: string;
}> = [
  {
    text: "https://kroybela.test/track-order?order=KB-261224-AB12CD",
    mask: 5,
    size: 33,
    sha: "4ac90e507ffacd2944565e4328aa611b4a923b0faced7f3d8d7e013df00354bc",
  },
  {
    text: "KB-261224-AB12CD",
    mask: 3,
    size: 25,
    sha: "9a48d4ecd3883a511f9d5a8c15a2c18973fc84a8a862d787b791dfa6467fbb36",
  },
  {
    text: "কয়েকটি বাংলা শব্দ এখানে",
    mask: 3,
    size: 37,
    sha: "5bc464346925b9f1938f7b215b9537022346162ded4ed74c72d03702ed6d29c3",
  },
];

describe("encodeQr", () => {
  it.each(REFERENCE)(
    "matches the reference matrix for $text",
    ({ text, mask, size, sha }) => {
      const qr = encodeQr(text, mask);
      expect(qr.size).toBe(size);
      expect(hash(qr.modules)).toBe(sha);
    },
  );

  it("auto-selected mask yields a valid symbol (size, finder patterns, timing row)", () => {
    const qr = encodeQr(REFERENCE[0].text);
    expect(qr.modules.length).toBe(qr.size);
    // Finder pattern: top-left 7x7 ring of dark modules with a light ring inside.
    expect(qr.modules[0].slice(0, 7).every(Boolean)).toBe(true);
    expect(qr.modules[6][0]).toBe(true);
    expect(qr.modules[1][1]).toBe(false);
    // Timing pattern alternates on row 6 between the finders.
    for (let x = 8; x < qr.size - 8; x++)
      expect(qr.modules[6][x]).toBe(x % 2 === 0);
    expect(qr.mask).toBeGreaterThanOrEqual(0);
    expect(qr.mask).toBeLessThanOrEqual(7);
  });

  it("picks the smallest version that fits and throws above version 10", () => {
    expect(encodeQr("KB-261224-AB12CD").version).toBe(2);
    expect(() => encodeQr("a".repeat(214))).toThrow(/too long/);
    expect(encodeQr("a".repeat(213)).version).toBe(10);
  });

  it("qrSvgPath draws one unit square per dark module", () => {
    const qr = encodeQr(REFERENCE[1].text, 3);
    const darkCount = qr.modules.flat().filter(Boolean).length;
    const path = qrSvgPath(qr, 4);
    expect(path.split("h1v1h-1z").length - 1).toBe(darkCount);
  });
});
