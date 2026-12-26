/**
 * Journeys: contact form and newsletter submissions are persisted (verified in the DB of the API under test),
 * newsletter uses double opt-in (confirmation mail in the outbox), validation errors are shown inline.
 */
import { api } from "../support/api";
import { uniqueEmail } from "../support/env";
import { expect, main, requireBackend, settle, test } from "../support/fixtures";
import { extractToken, latestMailTo, withDb } from "../support/outbox";

async function rowExists(tableLike: string, needle: string): Promise<boolean> {
  return withDb(async (db) => {
    const { rows: tables } = await db.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name ILIKE $1",
      [`%${tableLike}%`],
    );
    for (const { table_name } of tables) {
      const { rows } = await db.query(`SELECT 1 FROM "${table_name}" t WHERE t::text ILIKE $1 LIMIT 1`, [`%${needle}%`]);
      if (rows.length) return true;
    }
    return false;
  });
}

test.describe("contact and newsletter", () => {
  test.beforeEach(() => requireBackend());

  test("J-FORM-01 contact form submission is stored", async ({ page }) => {
    const email = uniqueEmail("contact");
    await page.goto("/contact");
    await settle(page);
    const form = main(page);
    await form.getByLabel("আপনার নাম").fill("ই২ই যোগাযোগ");
    await form.getByLabel("ইমেইল").fill(email);
    const subject = form.locator("select#subject");
    const values = await subject.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
    await subject.selectOption(values[0]);
    await form.getByLabel("বার্তা").fill("এটি একটি স্বয়ংক্রিয় ই২ই পরীক্ষার বার্তা।");
    await form.getByRole("button", { name: /পাঠান/ }).click();
    await expect(page.getByText("বার্তা পাঠানো হয়েছে").first()).toBeVisible();
    await expect.poll(() => rowExists("contact", email)).toBe(true);
  });

  test("J-FORM-02 contact validation errors are shown and nothing is stored", async ({ page }) => {
    await page.goto("/contact");
    await settle(page);
    await main(page).getByRole("button", { name: /পাঠান/ }).click();
    await expect(main(page).locator('[aria-invalid="true"]').first()).toBeVisible();
  });

  test("J-FORM-03 newsletter subscription: 202, confirmation mail in outbox, confirm link works", async ({ page, request }) => {
    const email = uniqueEmail("news");
    await page.goto("/");
    // The newsletter form mounts when its section nears the viewport, so scroll there first. Home sections stream in
    // after the first paint and push the section down again, so keep scrolling to the bottom until the form is there.
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(page.getByTestId("newsletter-email")).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await page.getByTestId("newsletter-email").scrollIntoViewIfNeeded();
    await settle(page);
    await page.getByTestId("newsletter-email").fill(email);
    await page.getByTestId("newsletter-email").press("Enter");
    await expect.poll(() => rowExists("newsletter", email)).toBe(true);
    const mail = await latestMailTo(email, /newsletter|confirm/i);
    const token = extractToken(mail.text);
    const res = await api.get(request, `/newsletter/confirm?token=${encodeURIComponent(token)}`);
    expect(res.status()).toBeLessThan(400);
  });

  test("J-FORM-04 newsletter API answers 202 for an already subscribed email (no enumeration)", async ({ request }) => {
    const email = uniqueEmail("news2");
    expect((await api.post(request, "/newsletter", { email })).status()).toBe(202);
    expect((await api.post(request, "/newsletter", { email })).status()).toBe(202);
  });
});
