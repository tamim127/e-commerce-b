import { integerToBanglaWords, paisaToBanglaWords, takaToBanglaWords } from "./bangla-words";

describe("Bangla amount in words (#18)", () => {
  it.each([
    [0, "শূন্য টাকা মাত্র"],
    [1, "এক টাকা মাত্র"],
    [15, "পনেরো টাকা মাত্র"],
    [99, "নিরানব্বই টাকা মাত্র"],
    [100, "একশত টাকা মাত্র"],
    [560, "পাঁচশত ষাট টাকা মাত্র"],
    [1500, "এক হাজার পাঁচশত টাকা মাত্র"],
    [10000, "দশ হাজার টাকা মাত্র"],
    [100000, "এক লক্ষ টাকা মাত্র"],
    [125000.5, "এক লক্ষ পঁচিশ হাজার টাকা পঞ্চাশ পয়সা মাত্র"],
    [999999.99, "নয় লক্ষ নিরানব্বই হাজার নয়শত নিরানব্বই টাকা নিরানব্বই পয়সা মাত্র"],
    [10000000, "এক কোটি টাকা মাত্র"],
    [12345678.05, "এক কোটি তেইশ লক্ষ পঁয়তাল্লিশ হাজার ছয়শত আটাত্তর টাকা পাঁচ পয়সা মাত্র"],
    [1500000000, "একশত পঞ্চাশ কোটি টাকা মাত্র"],
    [0.5, "পঞ্চাশ পয়সা মাত্র"],
    [1001, "এক হাজার এক টাকা মাত্র"],
    [100.1, "একশত টাকা দশ পয়সা মাত্র"],
  ])("%p -> %s", (amount, words) => {
    expect(takaToBanglaWords(amount)).toBe(words);
  });

  it("rounds to the nearest paisa (float input)", () => {
    expect(takaToBanglaWords(0.1 + 0.2)).toBe("ত্রিশ পয়সা মাত্র");
    expect(takaToBanglaWords(19.999)).toBe("বিশ টাকা মাত্র");
  });

  it("paisa and integer helpers; rejects negative / non-integer input", () => {
    expect(paisaToBanglaWords(150_000)).toBe("এক হাজার পাঁচশত টাকা মাত্র");
    expect(integerToBanglaWords(21)).toBe("একুশ");
    expect(() => takaToBanglaWords(-1)).toThrow(RangeError);
    expect(() => takaToBanglaWords(Number.NaN)).toThrow(RangeError);
    expect(() => paisaToBanglaWords(1.5)).toThrow(RangeError);
    expect(() => integerToBanglaWords(-3)).toThrow(RangeError);
  });

  it("covers every 0-99 word (distinct, non-empty)", () => {
    const words = Array.from({ length: 100 }, (_, i) => integerToBanglaWords(i));
    expect(new Set(words).size).toBe(100);
    expect(words.every((w) => w.length > 0)).toBe(true);
  });
});
