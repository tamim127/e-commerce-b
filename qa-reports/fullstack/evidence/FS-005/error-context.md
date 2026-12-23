# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: customer\checkout.spec.ts >> checkout and orders >> J-PAY-01 sandbox payment success: order becomes PAID only after server-side confirmation
- Location: e2e\customer\checkout.spec.ts:161:7

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "PAID"
Received: "PENDING"

Call Log:
- Timeout 20000ms exceeded while waiting on the predicate
```

# Page snapshot

```yaml
- main [ref=e2]:
  - heading "Sandbox পেমেন্ট" [level=1] [ref=e3]
  - note [ref=e4]: এটি শুধু ডেভেলপমেন্ট/টেস্টের জন্য সিমুলেশন। কোনো প্রকৃত লেনদেন হয় না।
  - paragraph [ref=e5]:
    - text: "অর্ডার:"
    - strong [ref=e6]: KB-261223-ST6KCV
  - paragraph [ref=e7]:
    - text: "পরিমাণ:"
    - strong [ref=e8]: ৳1160.00
  - paragraph [ref=e9]:
    - text: "বর্তমান অবস্থা:"
    - strong [ref=e10]: PENDING
  - button "পেমেন্ট সফল (success)" [ref=e12] [cursor=pointer]
  - button "পেমেন্ট ব্যর্থ (fail)" [ref=e14] [cursor=pointer]
```

# Test source

```ts
  79  |     await api.register(request, c);
  80  |     await api.login(page.request, c.email, c.password);
  81  |     const p = await pickSimpleProduct(page.request);
  82  |     await page.goto(`/product/${p.slug}`);
  83  |     await addCurrentProductToCart(page);
  84  |     await page.goto("/checkout");
  85  |     await fillCheckout(page, c);
  86  |     await choosePayment(page, /ক্যাশ অন ডেলিভারি/);
  87  |     await page.getByTestId("place-order").click();
  88  |     const orderNumber = await orderNumberFromSuccess(page);
  89  | 
  90  |     const mine = await json<{ items: Order[] }>(await api.get(page.request, "/me/orders"), 200);
  91  |     const order = mine.items.find((o) => o.orderNumber === orderNumber);
  92  |     expect(order, "order is in /me/orders").toBeTruthy();
  93  |     expect(order!.status).toBe("CONFIRMED");
  94  |     expect(paymentStatusOf(order!)).toBe("PENDING");
  95  | 
  96  |     await page.goto("/account/orders");
  97  |     await expect(main(page).getByText(orderNumber).first()).toBeVisible();
  98  |     // The order number is text; the row opens its detail through the "বিস্তারিত দেখুন" link.
  99  |     await main(page).getByRole("link", { name: "বিস্তারিত দেখুন" }).first().click();
  100 |     await expect(page).toHaveURL(new RegExp(`/account/orders/${orderNumber}`));
  101 |     await expect(main(page).getByText(p.name).first()).toBeVisible();
  102 |   });
  103 | 
  104 |   test("J-CHK-03 track order page: correct phone shows status, wrong phone shows not found", async ({ page }) => {
  105 |     const p = await pickSimpleProduct(page.request);
  106 |     await api.addToCart(page.request, p.id, 1);
  107 |     const { res, phone } = await placeOrderViaApi(page.request, "cod");
  108 |     const order = await json<Order>(res, [200, 201]);
  109 |     await page.goto("/track-order");
  110 |     await settle(page);
  111 |     await main(page).getByLabel("অর্ডার নম্বর").fill(order.orderNumber);
  112 |     await main(page).getByLabel("মোবাইল নম্বর").fill(phone);
  113 |     await main(page).getByRole("button", { name: "অবস্থা দেখুন" }).click();
  114 |     await expect(main(page).getByText(order.orderNumber).nth(0)).toBeVisible();
  115 | 
  116 |     await page.reload();
  117 |     await settle(page);
  118 |     await main(page).getByLabel("অর্ডার নম্বর").fill(order.orderNumber);
  119 |     await main(page).getByLabel("মোবাইল নম্বর").fill("01999999999");
  120 |     await main(page).getByRole("button", { name: "অবস্থা দেখুন" }).click();
  121 |     await expect(main(page).getByRole("alert").or(main(page).getByText(/পাওয়া যায়নি|খুঁজে পাওয়া/)).first()).toBeVisible();
  122 |   });
  123 | 
  124 |   test("J-CHK-04 Idempotency-Key: same key + same body returns the same order, different body is 409", async ({ page }) => {
  125 |     const p = await pickSimpleProduct(page.request);
  126 |     await api.addToCart(page.request, p.id, 1);
  127 |     const first = await placeOrderViaApi(page.request, "cod");
  128 |     const o1 = await json<Order>(first.res, [200, 201]);
  129 |     const again = await api.post(page.request, "/orders", first.body, { "Idempotency-Key": first.key });
  130 |     const o2 = await json<Order>(again, [200, 201]);
  131 |     expect(o2.orderNumber).toBe(o1.orderNumber);
  132 |     const changed = await api.post(page.request, "/orders", { ...first.body, note: "changed" }, { "Idempotency-Key": first.key });
  133 |     expect(changed.status()).toBe(409);
  134 |     expect(((await changed.json()) as { code: string }).code).toBe("IDEMPOTENCY_CONFLICT");
  135 |   });
  136 | 
  137 |   test("J-CHK-05 orders without Idempotency-Key are rejected; client-supplied prices are ignored", async ({ page }) => {
  138 |     const p = await pickSimpleProduct(page.request);
  139 |     await api.addToCart(page.request, p.id, 1);
  140 |     const name = "ই২ই এপিআই গ্রাহক";
  141 |     const phone = uniquePhone();
  142 |     const body = {
  143 |       customer: { fullName: name, email: uniqueEmail("nokey"), phone },
  144 |       shippingAddress: address(name, phone),
  145 |       shippingMethodId: await shippingMethodId(page.request),
  146 |       paymentMethod: "cod",
  147 |     };
  148 |     const noKey = await api.post(page.request, "/orders", body);
  149 |     expect(noKey.status()).toBe(400);
  150 |     // Tampered totals must be rejected by whitelist validation (400) or ignored (server totals win).
  151 |     const serverCart = await api.cart(page.request);
  152 |     const tampered = await api.post(page.request, "/orders", { ...body, total: 1, subtotal: 1, items: [{ productId: p.id, unitPrice: 1, quantity: 1 }] }, { "Idempotency-Key": randomUUID() });
  153 |     if (tampered.status() < 300) {
  154 |       const o = (await tampered.json()) as Order;
  155 |       expect(o.subtotal).toBeCloseTo(serverCart.subtotal, 2);
  156 |     } else {
  157 |       expect(tampered.status()).toBe(400);
  158 |     }
  159 |   });
  160 | 
  161 |   test("J-PAY-01 sandbox payment success: order becomes PAID only after server-side confirmation", async ({ page }) => {
  162 |     const p = await pickSimpleProduct(page.request);
  163 |     await api.addToCart(page.request, p.id, 1);
  164 |     const { res } = await placeOrderViaApi(page.request, "sandbox");
  165 |     const order = await json<Order>(res, [200, 201]);
  166 |     expect(order.status).toBe("PENDING_PAYMENT");
  167 |     const init = await json<{ provider: string; status: string; redirectUrl?: string }>(
  168 |       await api.post(page.request, "/payments/initiate", { orderNumber: order.orderNumber }, { "Idempotency-Key": randomUUID(), ...orderToken(order) }),
  169 |       [200, 201],
  170 |     );
  171 |     expect(init.provider).toBe("SANDBOX");
  172 |     expect(init.redirectUrl, "sandbox provider returns a hosted page").toBeTruthy();
  173 |     await page.goto(init.redirectUrl!);
  174 |     await settle(page);
  175 |     await page.getByRole("button", { name: /success|সফল|pay|পরিশোধ/i }).first().click();
  176 |     await expect.poll(async () => {
  177 |       const s = await json<{ paymentStatus?: string; status?: string }>(await api.get(page.request, `/orders/${order.orderNumber}/payment-status`, orderToken(order)), 200);
  178 |       return s.paymentStatus ?? s.status;
> 179 |     }, { timeout: 20_000 }).toBe("PAID");
      |                             ^ Error: expect(received).toBe(expected) // Object.is equality
  180 |   });
  181 | 
  182 |   test("J-PAY-02 sandbox payment failure: payment FAILED, order not confirmed, retry allowed", async ({ page }) => {
  183 |     const p = await pickSimpleProduct(page.request);
  184 |     await api.addToCart(page.request, p.id, 1);
  185 |     const { res } = await placeOrderViaApi(page.request, "sandbox");
  186 |     const order = await json<Order>(res, [200, 201]);
  187 |     const init = await json<{ redirectUrl?: string }>(
  188 |       await api.post(page.request, "/payments/initiate", { orderNumber: order.orderNumber }, { "Idempotency-Key": randomUUID(), ...orderToken(order) }),
  189 |       [200, 201],
  190 |     );
  191 |     await page.goto(init.redirectUrl!);
  192 |     await settle(page);
  193 |     await page.getByRole("button", { name: /fail|ব্যর্থ|decline|বাতিল/i }).first().click();
  194 |     await expect.poll(async () => {
  195 |       const s = await json<{ paymentStatus?: string; status?: string }>(await api.get(page.request, `/orders/${order.orderNumber}/payment-status`, orderToken(order)), 200);
  196 |       return s.paymentStatus ?? s.status;
  197 |     }, { timeout: 20_000 }).toBe("FAILED");
  198 |     const retry = await api.post(page.request, "/payments/initiate", { orderNumber: order.orderNumber }, { "Idempotency-Key": randomUUID(), ...orderToken(order) });
  199 |     expect(retry.status()).toBeLessThan(300);
  200 |   });
  201 | 
  202 |   test("J-PAY-03 a browser redirect alone never marks a payment PAID", async ({ page }) => {
  203 |     const p = await pickSimpleProduct(page.request);
  204 |     await api.addToCart(page.request, p.id, 1);
  205 |     const { res } = await placeOrderViaApi(page.request, "sandbox");
  206 |     const order = await json<Order>(res, [200, 201]);
  207 |     await page.goto(`/checkout/success?order=${order.orderNumber}&status=paid&payment=success`);
  208 |     const s = await json<{ paymentStatus?: string; status?: string }>(await api.get(page.request, `/orders/${order.orderNumber}/payment-status`, orderToken(order)), 200);
  209 |     expect(s.paymentStatus ?? s.status).not.toBe("PAID");
  210 |   });
  211 | });
  212 | 
```