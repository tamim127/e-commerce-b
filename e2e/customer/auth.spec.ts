/**
 * Journeys: registration, login, logout, wrong password, password recovery (token from EmailOutbox), session
 * persistence across reloads, protected account route redirect.
 */
import { api, json, newCustomer } from "../support/api";
import { expect, main, requireBackend, settle, test } from "../support/fixtures";
import { extractToken, latestMailTo } from "../support/outbox";

test.describe("customer authentication", () => {
  test.beforeEach(() => requireBackend());

  test("J-AUTH-01 register through the UI creates a persistent account and signs in", async ({ page, consoleErrors, browserName }) => {
    const c = newCustomer("reg");
    await page.goto("/register");
    await settle(page);
    const form = main(page);
    await form.getByLabel("পূর্ণ নাম").fill(c.fullName);
    await form.getByLabel("ইমেইল").fill(c.email);
    await form.getByLabel("মোবাইল নম্বর").fill(c.phone);
    await form.getByRole("textbox", { name: "পাসওয়ার্ড", exact: true }).fill(c.password);
    await form.getByLabel("পাসওয়ার্ড নিশ্চিত করুন").fill(c.password);
    await form.getByRole("checkbox").check();
    const registered = page.waitForResponse((r) => r.url().includes("/api/v1/auth/register") && r.request().method() === "POST");
    await form.getByRole("button", { name: "অ্যাকাউন্ট তৈরি করুন" }).click();
    const setCookie = (await (await registered).headerValue("set-cookie")) ?? "";
    await expect(page).toHaveURL(/\/account/);

    // Server side: the session cookie is httpOnly and /auth/me returns the new user.
    const cookies = await page.context().cookies();
    const session = cookies.find((k) => k.name === "kb_session");
    expect(session, "kb_session cookie").toBeTruthy();
    expect(session!.httpOnly).toBe(true);
    // SameSite is checked on the server's Set-Cookie header: the WebKit build for Windows does not implement
    // SameSite and reports "None" for every cookie in its jar, whatever the server sent.
    expect(setCookie).toMatch(/kb_session=[^;]*;.*SameSite=Lax/i);
    if (browserName !== "webkit") expect(session!.sameSite).toBe("Lax");
    const me = await json<{ email: string; fullName: string }>(await api.me(page.request), 200);
    expect(me.email).toBe(c.email);

    // Persistence: a brand-new context can log in with the same credentials.
    const other = await page.context().browser()!.newContext();
    const user = await api.login(other.request, c.email, c.password);
    expect(user.email).toBe(c.email);
    await other.close();
    expect(consoleErrors).toEqual([]);
  });

  test("J-AUTH-02 duplicate registration shows the server error and creates no session", async ({ page, request }) => {
    const c = newCustomer("dup");
    await api.register(request, c);
    await page.goto("/register");
    await settle(page);
    const form = main(page);
    await form.getByLabel("পূর্ণ নাম").fill(c.fullName);
    await form.getByLabel("ইমেইল").fill(c.email);
    await form.getByLabel("মোবাইল নম্বর").fill(c.phone);
    await form.getByRole("textbox", { name: "পাসওয়ার্ড", exact: true }).fill(c.password);
    await form.getByLabel("পাসওয়ার্ড নিশ্চিত করুন").fill(c.password);
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "অ্যাকাউন্ট তৈরি করুন" }).click();
    await expect(form.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/register/);
    expect((await api.me(page.request)).status()).toBe(401);
  });

  test("J-AUTH-03 login, session survives reload, logout ends the server session", async ({ page, request }) => {
    const c = newCustomer("login");
    await api.register(request, c);
    await page.goto("/login");
    await settle(page);
    await main(page).getByLabel("ইমেইল").fill(c.email);
    await main(page).getByLabel("পাসওয়ার্ড").fill(c.password);
    await main(page).getByRole("button", { name: "লগইন করুন" }).click();
    await expect(page).toHaveURL(/\/account/);
    await page.reload();
    await expect(page).toHaveURL(/\/account/);
    expect((await api.me(page.request)).status()).toBe(200);

    const sessionBefore = (await page.context().cookies()).find((k) => k.name === "kb_session")!.value;
    await page.getByRole("button", { name: /লগআউট/ }).first().click();
    await expect.poll(async () => (await api.me(page.request)).status()).toBe(401);

    // Replaying the old cookie must not work (server-side revocation, not just cookie deletion).
    const replay = await page.context().browser()!.newContext();
    await replay.addCookies([{ name: "kb_session", value: sessionBefore, url: page.url() }]);
    expect((await api.me(replay.request)).status()).toBe(401);
    await replay.close();
  });

  test("J-AUTH-04 wrong password shows a generic error", async ({ page, request }) => {
    const c = newCustomer("wrongpw");
    await api.register(request, c);
    await page.goto("/login");
    await settle(page);
    await main(page).getByLabel("ইমেইল").fill(c.email);
    await main(page).getByLabel("পাসওয়ার্ড").fill("Wrong12345");
    await main(page).getByRole("button", { name: "লগইন করুন" }).click();
    await expect(main(page).getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    expect((await api.me(page.request)).status()).toBe(401);
  });

  test("J-AUTH-05 account pages redirect guests to login", async ({ page }) => {
    await page.goto("/account/orders");
    await expect(page).toHaveURL(/\/login(\?|$)/);
  });

  test("J-AUTH-06 password recovery: request, token from outbox, reset, old password rejected", async ({ page, request }) => {
    const c = newCustomer("reset");
    await api.register(request, c);
    await page.goto("/forgot-password");
    await settle(page);
    await main(page).getByLabel("ইমেইল").fill(c.email);
    await main(page).getByRole("button", { name: "রিসেট লিংক পাঠান" }).click();
    await expect(main(page).getByRole("status")).toBeVisible();

    const mail = await latestMailTo(c.email, /reset/i);
    const token = extractToken(mail.text);
    const newPassword = "Reset98765x";

    // Prefer the UI reset page when it exists (A08); otherwise confirm through the API contract.
    const resetPage = await page.goto(`/reset-password?token=${encodeURIComponent(token)}`);
    if (resetPage && resetPage.status() === 200) {
      await settle(page);
      const pw = main(page).locator('input[type="password"]');
      await pw.nth(0).fill(newPassword);
      if ((await pw.count()) > 1) await pw.nth(1).fill(newPassword);
      await main(page).getByRole("button").filter({ hasText: /পাসওয়ার্ড|রিসেট|সংরক্ষণ/ }).first().click();
      await expect(main(page).getByRole("status").or(page.getByText(/সফল/)).first()).toBeVisible();
    } else {
      test.info().annotations.push({ type: "note", description: "no /reset-password page yet: confirmed via API" });
      await json(await api.post(request, "/auth/password-reset/confirm", { token, password: newPassword }), [200, 201, 204]);
    }

    expect((await api.post(request, "/auth/login", { email: c.email, password: c.password })).status()).toBe(401);
    await api.login(request, c.email, newPassword);
    // Token is single use.
    expect((await api.post(request, "/auth/password-reset/confirm", { token, password: "Another12345" })).status()).toBeGreaterThanOrEqual(400);
  });

  test("J-AUTH-07 password reset request for an unknown email is indistinguishable (202)", async ({ request }) => {
    const res = await api.post(request, "/auth/password-reset", { email: "nobody-e2e@example.test" });
    expect(res.status()).toBe(202);
  });
});
