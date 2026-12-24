import { describe, expect, it } from "vitest";
import { amountInBanglaWords, integerToBanglaWords } from "./bangla-words";

describe("amountInBanglaWords", () => {
  it("spells whole taka amounts", () => {
    expect(amountInBanglaWords(1500)).toBe("এক হাজার পাঁচশত টাকা মাত্র");
    expect(amountInBanglaWords(0)).toBe("শূন্য টাকা মাত্র");
    expect(amountInBanglaWords(100000)).toBe("এক লক্ষ টাকা মাত্র");
    expect(amountInBanglaWords(10000000)).toBe("এক কোটি টাকা মাত্র");
  });

  it("adds paisa when present and rounds to the paisa", () => {
    expect(amountInBanglaWords(50.5)).toBe("পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র");
    expect(amountInBanglaWords(1.01)).toBe("এক টাকা এক পয়সা মাত্র");
  });

  it("returns an empty string for non-finite input", () => {
    expect(amountInBanglaWords(Number.NaN)).toBe("");
    expect(amountInBanglaWords(Number.POSITIVE_INFINITY)).toBe("");
  });
});

describe("integerToBanglaWords", () => {
  it("uses the South Asian scale and the hundred suffix", () => {
    expect(integerToBanglaWords(105)).toBe("একশত পাঁচ");
    expect(integerToBanglaWords(12345)).toBe("বারো হাজার তিনশত পঁয়তাল্লিশ");
  });
});
