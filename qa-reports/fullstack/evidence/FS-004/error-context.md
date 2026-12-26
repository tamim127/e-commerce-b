# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: customer\cart-wishlist.spec.ts >> wishlist >> J-WISH-01 signed-in customer adds and removes a wishlist item; persisted server-side
- Location: e2e\customer\cart-wishlist.spec.ts:83:7

# Error details

```
Error: expect(received).not.toContain(expected) // indexOf

Expected substring: not "38380317-13bc-4788-aef6-6502c893484b"
Received string:        "{\"items\":[{\"productId\":\"38380317-13bc-4788-aef6-6502c893484b\",\"addedAt\":\"2026-12-23T09:06:57.110Z\",\"product\":{\"id\":\"38380317-13bc-4788-aef6-6502c893484b\",\"slug\":\"gf-gift-box\",\"name\":\"উপহার বক্স সেট\",\"nameEn\":null,\"description\":\"মোমবাতি, চকলেট ও কার্ড সহ সাজানো উপহার বক্স।\",\"categoryId\":\"c7135165-2be5-4e21-bbad-528c8ce26b32\",\"category\":{\"id\":\"c7135165-2be5-4e21-bbad-528c8ce26b32\",\"slug\":\"gifts\",\"name\":\"গিফট ও লাইফস্টাইল\"},\"brandId\":\"34b08dac-2b8d-4fdc-b037-f218fac4664a\",\"brandSlug\":\"bazarplus\",\"brandName\":\"KroyBela Basics\",\"images\":[\"/images/products/gf-gift-box.svg\"],\"imageAlts\":[\"উপহার বক্স সেট\"],\"price\":1100,\"compareAtPrice\":1400,\"listPrice\":1100,\"stock\":54,\"inStock\":true,\"rating\":4.7,\"reviewsCount\":167,\"soldCount\":1,\"attributes\":[{\"key\":\"occasion\",\"label\":\"উপলক্ষ\",\"value\":\"জন্মদিন ও ঈদ\"}],\"variantOptions\":[],\"variants\":[],\"tags\":[\"উপহার\"],\"isFeatured\":true,\"isActive\":true,\"createdAt\":\"2026-12-10T04:00:00.000Z\",\"publishedAt\":\"2026-12-10T04:00:00.000Z\",\"deliveryDays\":2,\"flashSale\":null}}],\"total\":1}"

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
        - link "ই২ই" [ref=f1e27] [cursor=pointer]:
          - /url: /account
        - link "উইশলিস্ট ১ টি পণ্য" [ref=f1e32] [cursor=pointer]:
          - /url: /wishlist
          - generic [ref=f1e35]: উইশলিস্ট
          - generic [aria-hidden] [ref=f1e36]: ১
        - link "কার্ট ০ টি পণ্য" [ref=f1e37] [cursor=pointer]:
          - /url: /cart
          - generic [ref=f1e43]: কার্ট
    - navigation "প্রধান নেভিগেশন" [ref=f1e46]:
      - list [ref=f1e47]:
        - listitem [ref=f1e48]:
          - button "সব ক্যাটাগরি" [ref=f1e49]
        - listitem [ref=f1e57]:
          - link "ফ্যাশন" [ref=f1e58] [cursor=pointer]:
            - /url: /category/fashion
        - listitem [ref=f1e59]:
          - link "ইলেকট্রনিকস" [ref=f1e60] [cursor=pointer]:
            - /url: /category/electronics
        - listitem [ref=f1e61]:
          - link "হোম লিভিং" [ref=f1e62] [cursor=pointer]:
            - /url: /category/home-living
        - listitem [ref=f1e63]:
          - link "হোম ডেকর" [ref=f1e64] [cursor=pointer]:
            - /url: /category/home-decor
        - listitem [ref=f1e65]:
          - link "কিচেন" [ref=f1e66] [cursor=pointer]:
            - /url: /category/kitchen
        - listitem [ref=f1e67]:
          - link "বিউটি" [ref=f1e68] [cursor=pointer]:
            - /url: /category/beauty
        - listitem [ref=f1e69]:
          - link "গ্রোসারি" [ref=f1e70] [cursor=pointer]:
            - /url: /category/grocery
        - listitem [ref=f1e71]:
          - link "স্পোর্টস" [ref=f1e72] [cursor=pointer]:
            - /url: /category/sports
        - listitem [ref=f1e73]:
          - link "বই ও স্টেশনারি" [ref=f1e74] [cursor=pointer]:
            - /url: /category/books
        - listitem [ref=f1e75]:
          - link "বেবি ও কিডস" [ref=f1e76] [cursor=pointer]:
            - /url: /category/baby-kids
        - listitem [ref=f1e77]:
          - link "গিফট ও লাইফস্টাইল" [ref=f1e78] [cursor=pointer]:
            - /url: /category/gifts
  - main [ref=f1e80]:
    - navigation "ব্রেডক্রাম্ব" [ref=f1e81]:
      - list [ref=f1e82]:
        - listitem [ref=f1e83]:
          - link "হোম" [ref=f1e84] [cursor=pointer]:
            - /url: /
        - listitem [ref=f1e85]:
          - generic [ref=f1e88]: উইশলিস্ট
    - heading "আমার উইশলিস্ট" [level=1] [ref=f1e89]
    - generic [ref=f1e90]:
      - generic [ref=f1e91]:
        - paragraph [ref=f1e92]: ১টি পণ্য সংরক্ষিত
        - button "সব মুছুন" [ref=f1e93]
      - list [ref=f1e97]:
        - listitem [ref=f1e98]:
          - link [ref=f1e99] [cursor=pointer]:
            - /url: /product/gf-gift-box
            - img "উপহার বক্স সেট" [ref=f1e100]
          - generic [ref=f1e101]:
            - paragraph [ref=f1e102]: KroyBela Basics
            - heading [level=3] [ref=f1e103]:
              - link "উপহার বক্স সেট" [ref=f1e104] [cursor=pointer]:
                - /url: /product/gf-gift-box
            - generic [ref=f1e105]:
              - img "৫ এর মধ্যে ৪.৭ রেটিং" [ref=f1e106]
              - generic [ref=f1e107]: (১৬৭)
            - generic [ref=f1e108]:
              - generic [ref=f1e109]: ৳১,১০০
              - generic [ref=f1e110]: ৳১,৪০০
              - generic [ref=f1e111]: ২১% ছাড়
            - paragraph [ref=f1e112]: স্টকে আছে
            - generic [ref=f1e113]:
              - button "কার্টে যোগ" [ref=f1e114]
              - button "উপহার বক্স সেট উইশলিস্ট থেকে সরান" [ref=f1e115]
  - contentinfo [ref=f1e119]:
    - generic [ref=f1e121]:
      - generic [ref=f1e122]:
        - generic [ref=f1e123]:
          - link "ক্রয়বেলা — হোমপেজ" [ref=f1e124] [cursor=pointer]:
            - /url: /
            - img "ক্রয়বেলা (KroyBela)" [ref=f1e125]
          - paragraph [ref=f1e126]: ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও আরও হাজারো পণ্য — ঢাকা থেকে সারা বাংলাদেশে দ্রুত ডেলিভারি।
        - generic [ref=f1e127]:
          - heading "ক্যাটাগরি" [level=2] [ref=f1e128]
          - list [ref=f1e129]:
            - listitem [ref=f1e130]:
              - link "ফ্যাশন" [ref=f1e131] [cursor=pointer]:
                - /url: /category/fashion
            - listitem [ref=f1e132]:
              - link "ইলেকট্রনিকস" [ref=f1e133] [cursor=pointer]:
                - /url: /category/electronics
            - listitem [ref=f1e134]:
              - link "হোম লিভিং" [ref=f1e135] [cursor=pointer]:
                - /url: /category/home-living
            - listitem [ref=f1e136]:
              - link "হোম ডেকর" [ref=f1e137] [cursor=pointer]:
                - /url: /category/home-decor
            - listitem [ref=f1e138]:
              - link "কিচেন" [ref=f1e139] [cursor=pointer]:
                - /url: /category/kitchen
            - listitem [ref=f1e140]:
              - link "বিউটি" [ref=f1e141] [cursor=pointer]:
                - /url: /category/beauty
            - listitem [ref=f1e142]:
              - link "গ্রোসারি" [ref=f1e143] [cursor=pointer]:
                - /url: /category/grocery
            - listitem [ref=f1e144]:
              - link "স্পোর্টস" [ref=f1e145] [cursor=pointer]:
                - /url: /category/sports
            - listitem [ref=f1e146]:
              - link "বই ও স্টেশনারি" [ref=f1e147] [cursor=pointer]:
                - /url: /category/books
            - listitem [ref=f1e148]:
              - link "বেবি ও কিডস" [ref=f1e149] [cursor=pointer]:
                - /url: /category/baby-kids
            - listitem [ref=f1e150]:
              - link "গিফট ও লাইফস্টাইল" [ref=f1e151] [cursor=pointer]:
                - /url: /category/gifts
        - generic [ref=f1e152]:
          - heading "সহায়তা" [level=2] [ref=f1e153]
          - list [ref=f1e154]:
            - listitem [ref=f1e155]:
              - link "আমাদের সম্পর্কে" [ref=f1e156] [cursor=pointer]:
                - /url: /about
            - listitem [ref=f1e157]:
              - link "যোগাযোগ" [ref=f1e158] [cursor=pointer]:
                - /url: /contact
            - listitem [ref=f1e159]:
              - link "অর্ডার ট্র্যাক করুন" [ref=f1e160] [cursor=pointer]:
                - /url: /track-order
            - listitem [ref=f1e161]:
              - link "রিটার্ন ও রিফান্ড" [ref=f1e162] [cursor=pointer]:
                - /url: /return-policy
            - listitem [ref=f1e163]:
              - link "প্রাইভেসি পলিসি" [ref=f1e164] [cursor=pointer]:
                - /url: /privacy-policy
            - listitem [ref=f1e165]:
              - link "শর্তাবলি" [ref=f1e166] [cursor=pointer]:
                - /url: /terms
        - generic [ref=f1e167]:
          - heading "যোগাযোগ" [level=2] [ref=f1e168]
          - list
          - paragraph [ref=f1e169]: পেমেন্ট পদ্ধতি
          - list [ref=f1e170]:
            - listitem [ref=f1e171]: ক্যাশ অন ডেলিভারি
            - listitem [ref=f1e172]: bKash
            - listitem [ref=f1e173]: Nagad
            - listitem [ref=f1e174]: কার্ড
      - generic [ref=f1e175]:
        - paragraph [ref=f1e176]: © ২০২৬ ক্রয়বেলা। সর্বস্বত্ব সংরক্ষিত।
        - paragraph [ref=f1e177]: ঢাকা, বাংলাদেশ · মূল্য টাকায় (৳)
  - alert [ref=f1e178]
  - region "Notifications alt+T"
```

# Test source

```ts
  1   | /**
  2   |  * Journeys: add to cart (product page), update quantity, remove, server-side persistence of the guest cart,
  3   |  * merge on login, wishlist add/remove persisted for a signed-in customer.
  4   |  */
  5   | import { api, json, newCustomer, pickSimpleProduct, type Cart } from "../support/api";
  6   | import { IS_BACKEND_MODE } from "../support/env";
  7   | import { expect, main, requireBackend, settle, test } from "../support/fixtures";
  8   | import { addCurrentProductToCart } from "../support/ui";
  9   | 
  10  | test.describe("cart", () => {
  11  |   test("J-CART-01 add to cart from the product page, change quantity, remove", async ({ page, request, consoleErrors }) => {
  12  |     let slug: string;
  13  |     let name: string;
  14  |     if (IS_BACKEND_MODE) {
  15  |       const p = await pickSimpleProduct(request);
  16  |       slug = p.slug;
  17  |       name = p.name;
  18  |       await page.goto(`/product/${slug}`);
  19  |     } else {
  20  |       await page.goto("/");
  21  |       await main(page).getByTestId("product-card").first().getByRole("link").first().click();
  22  |       await expect(page).toHaveURL(/\/product\//);
  23  |       slug = page.url().split("/product/")[1];
  24  |       name = (await main(page).getByRole("heading", { level: 1 }).innerText()).trim();
  25  |     }
  26  |     await addCurrentProductToCart(page);
  27  | 
  28  |     await page.goto("/cart");
  29  |     const line = main(page).getByRole("group", { name: `${name} এর পরিমাণ` });
  30  |     await expect(line).toBeVisible();
  31  |     await line.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
  32  |     await expect(line).toContainText("২");
  33  | 
  34  |     if (IS_BACKEND_MODE) {
  35  |       await expect.poll(async () => (await api.cart(page.request)).lines.find((l) => l.product.slug === slug)?.quantity).toBe(2);
  36  |       // Guest cart is server-side: reload keeps it.
  37  |       await page.reload();
  38  |       await expect(main(page).getByRole("group", { name: `${name} এর পরিমাণ` })).toContainText("২");
  39  |     }
  40  | 
  41  |     await main(page).getByRole("button", { name: `${name} কার্ট থেকে সরান` }).click();
  42  |     await expect(main(page).getByRole("group", { name: `${name} এর পরিমাণ` })).toHaveCount(0);
  43  |     if (IS_BACKEND_MODE) await expect.poll(async () => (await api.cart(page.request)).itemCount).toBe(0);
  44  |     expect(consoleErrors).toEqual([]);
  45  |   });
  46  | 
  47  |   test("J-CART-02 cart totals are computed by the server (subtotal = sum of lines)", async ({ page }) => {
  48  |     requireBackend();
  49  |     const p = await pickSimpleProduct(page.request);
  50  |     const cart = await api.addToCart(page.request, p.id, 3);
  51  |     const sum = cart.lines.reduce((s, l) => s + l.lineTotal, 0);
  52  |     expect(cart.subtotal).toBeCloseTo(sum, 2);
  53  |     for (const l of cart.lines) expect(l.lineTotal).toBeCloseTo(l.unitPrice * l.quantity, 2);
  54  |     expect(Number.isInteger(Math.round(cart.subtotal * 100))).toBe(true);
  55  |   });
  56  | 
  57  |   test("J-CART-03 guest cart is merged into the customer cart on login", async ({ page, request }) => {
  58  |     requireBackend();
  59  |     const c = newCustomer("merge");
  60  |     await api.register(request, c);
  61  |     const p = await pickSimpleProduct(page.request);
  62  |     await api.addToCart(page.request, p.id, 1);
  63  |     await api.login(page.request, c.email, c.password);
  64  |     const cart = await api.cart(page.request);
  65  |     expect(cart.lines.some((l) => l.product.id === p.id)).toBe(true);
  66  |   });
  67  | 
  68  |   test("J-CART-04 quantity above stock is rejected with OUT_OF_STOCK or capped", async ({ page }) => {
  69  |     requireBackend();
  70  |     const p = await pickSimpleProduct(page.request);
  71  |     const res = await api.post(page.request, "/cart/items", { productId: p.id, quantity: 100000 });
  72  |     if (res.status() < 300) {
  73  |       const cart = (await res.json()) as Cart;
  74  |       const line = cart.lines.find((l) => l.product.id === p.id)!;
  75  |       expect(line.quantity).toBeLessThan(100000);
  76  |     } else {
  77  |       expect([400, 409]).toContain(res.status());
  78  |     }
  79  |   });
  80  | });
  81  | 
  82  | test.describe("wishlist", () => {
  83  |   test("J-WISH-01 signed-in customer adds and removes a wishlist item; persisted server-side", async ({ page, request }) => {
  84  |     requireBackend();
  85  |     const c = newCustomer("wish");
  86  |     await api.register(request, c);
  87  |     await api.login(page.request, c.email, c.password);
  88  |     const p = await pickSimpleProduct(page.request);
  89  |     await page.goto(`/product/${p.slug}`);
  90  |     await settle(page);
  91  |     await main(page).getByRole("button", { name: "উইশলিস্টে যোগ করুন" }).first().click();
  92  |     await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).toContain(p.id);
  93  | 
  94  |     await page.goto("/wishlist");
  95  |     await expect(main(page).getByText(p.name).first()).toBeVisible();
  96  |     await main(page).getByRole("button", { name: `${p.name} উইশলিস্ট থেকে সরান` }).first().click();
> 97  |     await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).not.toContain(p.id);
      |                                                                                                                     ^ Error: expect(received).not.toContain(expected) // indexOf
  98  |   });
  99  | 
  100 |   test("J-WISH-02 wishlist API requires a session", async ({ request }) => {
  101 |     requireBackend();
  102 |     expect((await api.get(request, "/me/wishlist")).status()).toBe(401);
  103 |   });
  104 | });
  105 | 
```