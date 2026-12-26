# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: customer\regressions.spec.ts >> defect regressions >> FS-008 leaving the product page while add-to-cart is in flight gives exactly one line, quantity 1
- Location: e2e\customer\regressions.spec.ts:49:7

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  - 3
+ Received  + 1

- Array [
-   1,
- ]
+ Array []

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - link "মূল কনটেন্টে যান" [ref=f1e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=f1e3]:
    - generic [ref=f1e4]:
      - generic [ref=f1e5]:
        - generic [ref=f1e6]: নতুন
        - paragraph [ref=f1e7]:
          - text: ১৫০০ টাকার উপরে অর্ডারে
          - strong [ref=f1e8]: ফ্রি ডেলিভারি
          - text: — ঢাকায় ২৪ ঘণ্টায় পৌঁছে যাবে
      - button "ঘোষণা বন্ধ করুন" [ref=f1e9]
    - generic [ref=f1e13]:
      - link "ক্রয়বেলা — হোমপেজ" [ref=f1e14] [cursor=pointer]:
        - /url: /
        - img "ক্রয়বেলা (KroyBela)" [ref=f1e15]
      - search [ref=f1e18]:
        - generic [ref=f1e19]: পণ্য খুঁজুন
        - combobox "পণ্য খুঁজুন" [ref=f1e23]
        - button "খুঁজুন" [ref=f1e24]
      - navigation "অ্যাকাউন্ট ও কার্ট" [ref=f1e26]:
        - link "লগইন" [ref=f1e27] [cursor=pointer]:
          - /url: /login
        - link "উইশলিস্ট ০ টি পণ্য" [ref=f1e32] [cursor=pointer]:
          - /url: /wishlist
          - generic [ref=f1e35]: উইশলিস্ট
        - link "কার্ট ০ টি পণ্য" [ref=f1e36] [cursor=pointer]:
          - /url: /cart
          - generic [ref=f1e42]: কার্ট
    - navigation "প্রধান নেভিগেশন" [ref=f1e45]:
      - list [ref=f1e46]:
        - listitem [ref=f1e47]:
          - button "সব ক্যাটাগরি" [ref=f1e48]
        - listitem [ref=f1e56]:
          - link "ফ্যাশন" [ref=f1e57] [cursor=pointer]:
            - /url: /category/fashion
        - listitem [ref=f1e58]:
          - link "ইলেকট্রনিকস" [ref=f1e59] [cursor=pointer]:
            - /url: /category/electronics
        - listitem [ref=f1e60]:
          - link "হোম লিভিং" [ref=f1e61] [cursor=pointer]:
            - /url: /category/home-living
        - listitem [ref=f1e62]:
          - link "হোম ডেকর" [ref=f1e63] [cursor=pointer]:
            - /url: /category/home-decor
        - listitem [ref=f1e64]:
          - link "কিচেন" [ref=f1e65] [cursor=pointer]:
            - /url: /category/kitchen
        - listitem [ref=f1e66]:
          - link "বিউটি" [ref=f1e67] [cursor=pointer]:
            - /url: /category/beauty
        - listitem [ref=f1e68]:
          - link "গ্রোসারি" [ref=f1e69] [cursor=pointer]:
            - /url: /category/grocery
        - listitem [ref=f1e70]:
          - link "স্পোর্টস" [ref=f1e71] [cursor=pointer]:
            - /url: /category/sports
        - listitem [ref=f1e72]:
          - link "বই ও স্টেশনারি" [ref=f1e73] [cursor=pointer]:
            - /url: /category/books
        - listitem [ref=f1e74]:
          - link "বেবি ও কিডস" [ref=f1e75] [cursor=pointer]:
            - /url: /category/baby-kids
        - listitem [ref=f1e76]:
          - link "গিফট ও লাইফস্টাইল" [ref=f1e77] [cursor=pointer]:
            - /url: /category/gifts
  - main [ref=f1e79]:
    - navigation "ব্রেডক্রাম্ব" [ref=f1e80]:
      - list [ref=f1e81]:
        - listitem [ref=f1e82]:
          - link "হোম" [ref=f1e83] [cursor=pointer]:
            - /url: /
        - listitem [ref=f1e84]:
          - generic [ref=f1e87]: শপিং কার্ট
    - heading "শপিং কার্ট" [level=1] [ref=f1e88]
    - status [ref=f1e89]:
      - heading "আপনার কার্ট খালি" [level=2] [ref=f1e95]
      - paragraph [ref=f1e96]: পছন্দের পণ্য কার্টে যোগ করে এখানে দেখুন।
      - button "কেনাকাটা শুরু করুন" [ref=f1e98] [cursor=pointer]
  - contentinfo [ref=f1e99]:
    - generic [ref=f1e101]:
      - generic [ref=f1e102]:
        - generic [ref=f1e103]:
          - link "ক্রয়বেলা — হোমপেজ" [ref=f1e104] [cursor=pointer]:
            - /url: /
            - img "ক্রয়বেলা (KroyBela)" [ref=f1e105]
          - paragraph [ref=f1e106]: ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও আরও হাজারো পণ্য — ঢাকা থেকে সারা বাংলাদেশে দ্রুত ডেলিভারি।
        - generic [ref=f1e107]:
          - heading "ক্যাটাগরি" [level=2] [ref=f1e108]
          - list [ref=f1e109]:
            - listitem [ref=f1e110]:
              - link "ফ্যাশন" [ref=f1e111] [cursor=pointer]:
                - /url: /category/fashion
            - listitem [ref=f1e112]:
              - link "ইলেকট্রনিকস" [ref=f1e113] [cursor=pointer]:
                - /url: /category/electronics
            - listitem [ref=f1e114]:
              - link "হোম লিভিং" [ref=f1e115] [cursor=pointer]:
                - /url: /category/home-living
            - listitem [ref=f1e116]:
              - link "হোম ডেকর" [ref=f1e117] [cursor=pointer]:
                - /url: /category/home-decor
            - listitem [ref=f1e118]:
              - link "কিচেন" [ref=f1e119] [cursor=pointer]:
                - /url: /category/kitchen
            - listitem [ref=f1e120]:
              - link "বিউটি" [ref=f1e121] [cursor=pointer]:
                - /url: /category/beauty
            - listitem [ref=f1e122]:
              - link "গ্রোসারি" [ref=f1e123] [cursor=pointer]:
                - /url: /category/grocery
            - listitem [ref=f1e124]:
              - link "স্পোর্টস" [ref=f1e125] [cursor=pointer]:
                - /url: /category/sports
            - listitem [ref=f1e126]:
              - link "বই ও স্টেশনারি" [ref=f1e127] [cursor=pointer]:
                - /url: /category/books
            - listitem [ref=f1e128]:
              - link "বেবি ও কিডস" [ref=f1e129] [cursor=pointer]:
                - /url: /category/baby-kids
            - listitem [ref=f1e130]:
              - link "গিফট ও লাইফস্টাইল" [ref=f1e131] [cursor=pointer]:
                - /url: /category/gifts
        - generic [ref=f1e132]:
          - heading "সহায়তা" [level=2] [ref=f1e133]
          - list [ref=f1e134]:
            - listitem [ref=f1e135]:
              - link "আমাদের সম্পর্কে" [ref=f1e136] [cursor=pointer]:
                - /url: /about
            - listitem [ref=f1e137]:
              - link "যোগাযোগ" [ref=f1e138] [cursor=pointer]:
                - /url: /contact
            - listitem [ref=f1e139]:
              - link "অর্ডার ট্র্যাক করুন" [ref=f1e140] [cursor=pointer]:
                - /url: /track-order
            - listitem [ref=f1e141]:
              - link "রিটার্ন ও রিফান্ড" [ref=f1e142] [cursor=pointer]:
                - /url: /return-policy
            - listitem [ref=f1e143]:
              - link "প্রাইভেসি পলিসি" [ref=f1e144] [cursor=pointer]:
                - /url: /privacy-policy
            - listitem [ref=f1e145]:
              - link "শর্তাবলি" [ref=f1e146] [cursor=pointer]:
                - /url: /terms
        - generic [ref=f1e147]:
          - heading "যোগাযোগ" [level=2] [ref=f1e148]
          - list
          - paragraph [ref=f1e149]: পেমেন্ট পদ্ধতি
          - list [ref=f1e150]:
            - listitem [ref=f1e151]: ক্যাশ অন ডেলিভারি
            - listitem [ref=f1e152]: bKash
            - listitem [ref=f1e153]: Nagad
            - listitem [ref=f1e154]: কার্ড
      - generic [ref=f1e155]:
        - paragraph [ref=f1e156]: © ২০২৬ ক্রয়বেলা। সর্বস্বত্ব সংরক্ষিত।
        - paragraph [ref=f1e157]: ঢাকা, বাংলাদেশ · মূল্য টাকায় (৳)
  - alert [ref=f1e158]
```

# Test source

```ts
  1  | /**
  2  |  * Regression checks for defects found by the full-stack suite (engineering/DEFECTS.md). Each test reproduces the
  3  |  * original scenario, including the timing that triggered it (no extra waiting where the bug needed none).
  4  |  */
  5  | import { api, json, newCustomer, pickSimpleProduct } from "../support/api";
  6  | import { expect, main, requireBackend, settle, test } from "../support/fixtures";
  7  | 
  8  | test.describe("defect regressions", () => {
  9  |   test("FS-004 wishlist removal right after page load is kept on the account", async ({ page, request }) => {
  10 |     requireBackend();
  11 |     const c = newCustomer("fs004");
  12 |     await api.register(request, c);
  13 |     await api.login(page.request, c.email, c.password);
  14 |     const p = await pickSimpleProduct(page.request);
  15 |     await page.goto(`/product/${p.slug}`);
  16 |     await settle(page);
  17 |     await main(page).getByRole("button", { name: "উইশলিস্টে যোগ করুন" }).first().click();
  18 |     await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).toContain(p.id);
  19 | 
  20 |     // Click as soon as the button exists: before /auth/me has resolved is the case that used to lose the removal.
  21 |     await page.goto("/wishlist", { waitUntil: "commit" });
  22 |     await main(page).getByRole("button", { name: `${p.name} উইশলিস্ট থেকে সরান` }).first().click();
  23 |     await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).not.toContain(p.id);
  24 |     await page.waitForTimeout(2_000); // the sign-in merge must not bring it back
  25 |     expect(JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).not.toContain(p.id);
  26 |   });
  27 | 
  28 |   test("FS-006 guest account pages have exactly one h1", async ({ page }) => {
  29 |     for (const path of ["/account", "/account/orders"]) {
  30 |       await page.goto(path);
  31 |       await settle(page);
  32 |       await expect(page.locator("h1")).toHaveCount(1);
  33 |     }
  34 |   });
  35 | 
  36 |   test("FS-007 mega menu stays closed after clicking a category in the bar", async ({ page, isMobile }) => {
  37 |     test.skip(isMobile || (page.viewportSize()?.width ?? 0) < 1024, "desktop category bar only");
  38 |     await page.goto("/");
  39 |     await settle(page);
  40 |     const link = page.locator("header nav[aria-label='প্রধান নেভিগেশন'] a[href^='/category/']").first();
  41 |     await link.hover();
  42 |     await link.click();
  43 |     await page.waitForURL(/\/category\//);
  44 |     await settle(page);
  45 |     await page.waitForTimeout(1_500); // longer than the hover open delay; the pointer stays on the link
  46 |     await expect(page.locator("#mega-panel")).toBeHidden();
  47 |   });
  48 | 
  49 |   test("FS-008 leaving the product page while add-to-cart is in flight gives exactly one line, quantity 1", async ({ page }) => {
  50 |     requireBackend();
  51 |     const p = await pickSimpleProduct(page.request);
  52 |     await page.goto(`/product/${p.slug}`);
  53 |     await settle(page);
  54 |     await page.locator('[data-testid="add-to-cart"]:visible, [data-testid="add-to-cart-sticky"]:visible').first().click();
  55 |     await page.goto("/cart"); // no wait: this used to abort the add and duplicate or drop the line
  56 |     await settle(page);
  57 |     const qty = async () => (await api.cart(page.request)).lines.filter((l) => l.product.slug === p.slug).map((l) => l.quantity);
> 58 |     await expect.poll(qty).toEqual([1]);
     |                            ^ Error: expect(received).toEqual(expected) // deep equality
  59 |     await page.waitForTimeout(2_000); // later start-up syncs must not add it again
  60 |     expect(await qty()).toEqual([1]);
  61 |     await page.goto("/checkout");
  62 |     await expect(page.getByTestId("place-order")).toBeVisible();
  63 |   });
  64 | });
  65 | 
```