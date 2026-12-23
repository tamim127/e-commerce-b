# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: a11y\axe.spec.ts >> accessibility (axe) >> A11Y checkout with a cart and cart with items
- Location: e2e\a11y\axe.spec.ts:36:7

# Error details

```
Error: /cart (items): [
 {
  "id": "label-content-name-mismatch",
  "impact": "serious",
  "help": "Elements must have their visible text as part of their accessible name",
  "nodes": [
   "a[data-testid=\"cart-link\"]"
  ]
 }
]

expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 10

- Array []
+ Array [
+   Object {
+     "help": "Elements must have their visible text as part of their accessible name",
+     "id": "label-content-name-mismatch",
+     "impact": "serious",
+     "nodes": Array [
+       "a[data-testid=\"cart-link\"]",
+     ],
+   },
+ ]
```

# Page snapshot

```yaml
- generic [active] [ref=f3e1]:
  - link "মূল কনটেন্টে যান" [ref=f3e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=f3e3]:
    - generic [ref=f3e4]:
      - generic [ref=f3e5]:
        - generic [ref=f3e6]: নতুন
        - paragraph [ref=f3e7]:
          - text: ১৫০০ টাকার উপরে অর্ডারে
          - strong [ref=f3e8]: ফ্রি ডেলিভারি
          - text: — ঢাকায় ২৪ ঘণ্টায় পৌঁছে যাবে
      - button "ঘোষণা বন্ধ করুন" [ref=f3e9]
    - generic [ref=f3e13]:
      - link "ক্রয়বেলা — হোমপেজ" [ref=f3e14] [cursor=pointer]:
        - /url: /
        - img "ক্রয়বেলা (KroyBela)" [ref=f3e15]
      - search [ref=f3e18]:
        - generic [ref=f3e19]: পণ্য খুঁজুন
        - combobox "পণ্য খুঁজুন" [ref=f3e23]
        - button "খুঁজুন" [ref=f3e24]
      - navigation "অ্যাকাউন্ট ও কার্ট" [ref=f3e26]:
        - link "লগইন" [ref=f3e27] [cursor=pointer]:
          - /url: /login
        - link "উইশলিস্ট, ০টি পণ্য" [ref=f3e32] [cursor=pointer]:
          - /url: /wishlist
          - generic [ref=f3e35]: উইশলিস্ট
        - link "কার্ট, ১টি পণ্য" [ref=f3e36] [cursor=pointer]:
          - /url: /cart
          - generic [ref=f3e42]: কার্ট
          - generic [aria-hidden] [ref=f3e43]: ১
    - navigation "প্রধান নেভিগেশন" [ref=f3e46]:
      - list [ref=f3e47]:
        - listitem [ref=f3e48]:
          - button "সব ক্যাটাগরি" [ref=f3e49]
        - listitem [ref=f3e57]:
          - link "ফ্যাশন" [ref=f3e58] [cursor=pointer]:
            - /url: /category/fashion
        - listitem [ref=f3e59]:
          - link "ইলেকট্রনিকস" [ref=f3e60] [cursor=pointer]:
            - /url: /category/electronics
        - listitem [ref=f3e61]:
          - link "হোম লিভিং" [ref=f3e62] [cursor=pointer]:
            - /url: /category/home-living
        - listitem [ref=f3e63]:
          - link "হোম ডেকর" [ref=f3e64] [cursor=pointer]:
            - /url: /category/home-decor
        - listitem [ref=f3e65]:
          - link "কিচেন" [ref=f3e66] [cursor=pointer]:
            - /url: /category/kitchen
        - listitem [ref=f3e67]:
          - link "বিউটি" [ref=f3e68] [cursor=pointer]:
            - /url: /category/beauty
        - listitem [ref=f3e69]:
          - link "গ্রোসারি" [ref=f3e70] [cursor=pointer]:
            - /url: /category/grocery
        - listitem [ref=f3e71]:
          - link "স্পোর্টস" [ref=f3e72] [cursor=pointer]:
            - /url: /category/sports
        - listitem [ref=f3e73]:
          - link "বই ও স্টেশনারি" [ref=f3e74] [cursor=pointer]:
            - /url: /category/books
        - listitem [ref=f3e75]:
          - link "বেবি ও কিডস" [ref=f3e76] [cursor=pointer]:
            - /url: /category/baby-kids
        - listitem [ref=f3e77]:
          - link "গিফট ও লাইফস্টাইল" [ref=f3e78] [cursor=pointer]:
            - /url: /category/gifts
  - main [ref=f3e80]:
    - navigation "ব্রেডক্রাম্ব" [ref=f3e81]:
      - list [ref=f3e82]:
        - listitem [ref=f3e83]:
          - link "হোম" [ref=f3e84] [cursor=pointer]:
            - /url: /
        - listitem [ref=f3e85]:
          - generic [ref=f3e88]: শপিং কার্ট
    - heading "শপিং কার্ট" [level=1] [ref=f3e89]
    - generic [ref=f3e90]:
      - region [ref=f3e91]:
        - generic [ref=f3e92]:
          - heading "কার্টের পণ্য (১টি)" [level=2] [ref=f3e93]:
            - text: কার্টের পণ্য
            - generic [ref=f3e94]: (১টি)
          - button "সব মুছুন" [ref=f3e95]
        - list [ref=f3e99]:
          - listitem [ref=f3e100]:
            - link [aria-hidden] [ref=f3e101] [cursor=pointer]:
              - /url: /product/amazon-echo-plus-99
            - generic [ref=f3e102]:
              - generic [ref=f3e103]:
                - heading [level=3] [ref=f3e105]:
                  - link "Amazon Echo Plus" [ref=f3e106] [cursor=pointer]:
                    - /url: /product/amazon-echo-plus-99
                - button "Amazon Echo Plus কার্ট থেকে সরান" [ref=f3e107]
              - generic [ref=f3e111]:
                - generic [ref=f3e112]: ৳১২,০০০
                - generic [ref=f3e113]: ৳১৩,৬৫০
                - generic [ref=f3e114]: ১২% ছাড়
              - generic [ref=f3e115]:
                - group "Amazon Echo Plus এর পরিমাণ" [ref=f3e116]:
                  - button "পরিমাণ কমান" [disabled] [ref=f3e117]
                  - status [ref=f3e119]: ১
                  - button "পরিমাণ বাড়ান" [ref=f3e120]
                - paragraph [ref=f3e122]: ৳১২,০০০
      - complementary [ref=f3e123]:
        - region [ref=f3e124]:
          - heading "অর্ডার সারাংশ" [level=2] [ref=f3e125]
          - generic [ref=f3e126]:
            - generic [ref=f3e127]:
              - term [ref=f3e128]: সাবটোটাল (১টি পণ্য)
              - definition [ref=f3e129]: ৳১২,০০০
            - generic [ref=f3e130]:
              - term [ref=f3e131]: ছাড়
              - definition [ref=f3e132]: ০
            - generic [ref=f3e133]:
              - term [ref=f3e134]: ডেলিভারি চার্জ
              - definition [ref=f3e135]: ফ্রি
          - generic [ref=f3e136]:
            - generic [ref=f3e137]: মোট
            - generic [ref=f3e138]: ৳১২,০০০
          - button "চেকআউটে যান" [ref=f3e139] [cursor=pointer]
          - link "কেনাকাটা চালিয়ে যান" [ref=f3e140] [cursor=pointer]:
            - /url: /categories
        - region [ref=f3e141]:
          - heading "কুপন কোড" [level=2] [ref=f3e142]
          - generic [ref=f3e143]:
            - generic [ref=f3e144]: কুপন কোড
            - generic [ref=f3e145]:
              - textbox "কুপন কোড" [ref=f3e146]:
                - /placeholder: কুপন কোড লিখুন
              - button "প্রয়োগ" [ref=f3e147]
  - contentinfo [ref=f3e148]:
    - generic [ref=f3e150]:
      - generic [ref=f3e151]:
        - generic [ref=f3e152]:
          - link "ক্রয়বেলা — হোমপেজ" [ref=f3e153] [cursor=pointer]:
            - /url: /
            - img "ক্রয়বেলা (KroyBela)" [ref=f3e154]
          - paragraph [ref=f3e155]: ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও আরও হাজারো পণ্য — ঢাকা থেকে সারা বাংলাদেশে দ্রুত ডেলিভারি।
          - generic [ref=f3e156]:
            - link "Facebook পেজ" [ref=f3e157] [cursor=pointer]:
              - /url: https://facebook.com
              - generic [aria-hidden] [ref=f3e158]: f
            - link "Instagram পেজ" [ref=f3e159] [cursor=pointer]:
              - /url: https://instagram.com
            - link "YouTube পেজ" [ref=f3e163] [cursor=pointer]:
              - /url: https://youtube.com
        - generic [ref=f3e166]:
          - heading "ক্যাটাগরি" [level=2] [ref=f3e167]
          - list [ref=f3e168]:
            - listitem [ref=f3e169]:
              - link "ফ্যাশন" [ref=f3e170] [cursor=pointer]:
                - /url: /category/fashion
            - listitem [ref=f3e171]:
              - link "ইলেকট্রনিকস" [ref=f3e172] [cursor=pointer]:
                - /url: /category/electronics
            - listitem [ref=f3e173]:
              - link "হোম লিভিং" [ref=f3e174] [cursor=pointer]:
                - /url: /category/home-living
            - listitem [ref=f3e175]:
              - link "হোম ডেকর" [ref=f3e176] [cursor=pointer]:
                - /url: /category/home-decor
            - listitem [ref=f3e177]:
              - link "কিচেন" [ref=f3e178] [cursor=pointer]:
                - /url: /category/kitchen
            - listitem [ref=f3e179]:
              - link "বিউটি" [ref=f3e180] [cursor=pointer]:
                - /url: /category/beauty
            - listitem [ref=f3e181]:
              - link "গ্রোসারি" [ref=f3e182] [cursor=pointer]:
                - /url: /category/grocery
            - listitem [ref=f3e183]:
              - link "স্পোর্টস" [ref=f3e184] [cursor=pointer]:
                - /url: /category/sports
            - listitem [ref=f3e185]:
              - link "বই ও স্টেশনারি" [ref=f3e186] [cursor=pointer]:
                - /url: /category/books
            - listitem [ref=f3e187]:
              - link "বেবি ও কিডস" [ref=f3e188] [cursor=pointer]:
                - /url: /category/baby-kids
            - listitem [ref=f3e189]:
              - link "গিফট ও লাইফস্টাইল" [ref=f3e190] [cursor=pointer]:
                - /url: /category/gifts
        - generic [ref=f3e191]:
          - heading "সহায়তা" [level=2] [ref=f3e192]
          - list [ref=f3e193]:
            - listitem [ref=f3e194]:
              - link "আমাদের সম্পর্কে" [ref=f3e195] [cursor=pointer]:
                - /url: /about
            - listitem [ref=f3e196]:
              - link "যোগাযোগ" [ref=f3e197] [cursor=pointer]:
                - /url: /contact
            - listitem [ref=f3e198]:
              - link "অর্ডার ট্র্যাক করুন" [ref=f3e199] [cursor=pointer]:
                - /url: /track-order
            - listitem [ref=f3e200]:
              - link "রিটার্ন ও রিফান্ড" [ref=f3e201] [cursor=pointer]:
                - /url: /return-policy
            - listitem [ref=f3e202]:
              - link "প্রাইভেসি পলিসি" [ref=f3e203] [cursor=pointer]:
                - /url: /privacy-policy
            - listitem [ref=f3e204]:
              - link "শর্তাবলি" [ref=f3e205] [cursor=pointer]:
                - /url: /terms
        - generic [ref=f3e206]:
          - heading "যোগাযোগ" [level=2] [ref=f3e207]
          - list [ref=f3e208]:
            - listitem [ref=f3e209]:
              - link "+880 9612-000000" [ref=f3e212] [cursor=pointer]:
                - /url: tel:+8809612000000
            - listitem [ref=f3e213]:
              - link "support@example.com" [ref=f3e217] [cursor=pointer]:
                - /url: mailto:support@example.com
            - listitem [ref=f3e218]: ধানমন্ডি, ঢাকা-১২০৫
          - paragraph [ref=f3e222]: পেমেন্ট পদ্ধতি
          - list [ref=f3e223]:
            - listitem [ref=f3e224]: ক্যাশ অন ডেলিভারি
            - listitem [ref=f3e225]: bKash
            - listitem [ref=f3e226]: Nagad
            - listitem [ref=f3e227]: কার্ড
      - generic [ref=f3e228]:
        - paragraph [ref=f3e229]: © ২০২৬ ক্রয়বেলা। সর্বস্বত্ব সংরক্ষিত।
        - paragraph [ref=f3e230]: ঢাকা, বাংলাদেশ · মূল্য টাকায় (৳)
  - alert [ref=f3e231]
```

# Test source

```ts
  1  | /**
  2  |  * Accessibility: axe-core WCAG 2.1 A/AA on every customer page (guest pages, dynamic category/product pages,
  3  |  * checkout with a cart, signed-in account pages). Critical and serious violations fail the test; moderate and
  4  |  * minor ones are attached to the report.
  5  |  */
  6  | import { api, pickSimpleProduct } from "../support/api";
  7  | import { IS_BACKEND_MODE } from "../support/env";
  8  | import { axeScan, expect, settle, test } from "../support/fixtures";
  9  | import { ACCOUNT_PAGES, STATIC_PAGES, dynamicPages, signInFresh } from "../support/pages";
  10 | import { addCurrentProductToCart } from "../support/ui";
  11 | 
  12 | async function assertAccessible(page: import("@playwright/test").Page, path: string) {
  13 |   await settle(page);
  14 |   const violations = await axeScan(page);
  15 |   test.info().annotations.push({ type: `axe ${path}`, description: JSON.stringify(violations) });
  16 |   const blocking = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
> 17 |   expect(blocking, `${path}: ${JSON.stringify(blocking, null, 1)}`).toEqual([]);
     |                                                                     ^ Error: /cart (items): [
  18 | }
  19 | 
  20 | test.describe("accessibility (axe)", () => {
  21 |   for (const path of STATIC_PAGES) {
  22 |     test(`A11Y ${path}`, async ({ page }) => {
  23 |       await page.goto(path);
  24 |       await assertAccessible(page, path);
  25 |     });
  26 |   }
  27 | 
  28 |   test("A11Y category and product pages", async ({ page, request }) => {
  29 |     const { category, product } = await dynamicPages(page, request);
  30 |     await page.goto(category);
  31 |     await assertAccessible(page, category);
  32 |     await page.goto(product);
  33 |     await assertAccessible(page, product);
  34 |   });
  35 | 
  36 |   test("A11Y checkout with a cart and cart with items", async ({ page, request }) => {
  37 |     if (IS_BACKEND_MODE) {
  38 |       const p = await pickSimpleProduct(request);
  39 |       await page.goto(`/product/${p.slug}`);
  40 |     } else {
  41 |       const { product } = await dynamicPages(page, request);
  42 |       await page.goto(product);
  43 |     }
  44 |     await addCurrentProductToCart(page);
  45 |     await page.goto("/cart");
  46 |     await assertAccessible(page, "/cart (items)");
  47 |     await page.goto("/checkout");
  48 |     await assertAccessible(page, "/checkout");
  49 |     // Submitting empty shows errors; error state must also be accessible.
  50 |     await page.getByTestId("place-order").click();
  51 |     await assertAccessible(page, "/checkout (errors)");
  52 |   });
  53 | 
  54 |   test("A11Y signed-in account pages", async ({ page }) => {
  55 |     test.skip(!IS_BACKEND_MODE, "needs the real backend for a session");
  56 |     await signInFresh(page, "a11y");
  57 |     expect((await api.me(page.request)).status()).toBe(200);
  58 |     for (const path of ACCOUNT_PAGES) {
  59 |       await page.goto(path);
  60 |       await assertAccessible(page, path);
  61 |     }
  62 |   });
  63 | });
  64 | 
```