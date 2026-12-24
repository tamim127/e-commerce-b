import { createTransport, OutboxTransport, SmtpTransport } from "./mail.transport";
import { MailService } from "./mail.service";
import { escapeHtml, formatTaka, isMailTemplate, renderMail } from "./templates";

describe("mail templates", () => {
  it("escapes HTML", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
  it("formats Taka with Bengali digits", () => {
    expect(formatTaka(1234567)).toBe("৳১,২৩৪,৫৬৭");
    expect(formatTaka(99.5)).toBe("৳৯৯.৫০");
  });
  it("renders every template in Bengali with escaped data", () => {
    const xss = "<script>alert(1)</script>";
    const cases = [
      renderMail("verify-email", { fullName: xss, verifyUrl: "https://shop.example.test/verify-email?token=abc", expiresInHours: 24 }),
      renderMail("password-reset", { fullName: xss, resetUrl: "https://shop.example.test/reset-password?token=abc", expiresInMinutes: 30 }),
      renderMail("password-changed", { fullName: xss }),
      renderMail("order-confirmation", {
        fullName: xss,
        orderNumber: "KB-1",
        total: 1500,
        items: [{ name: xss, quantity: 2, lineTotal: 1500 }],
        paymentMethod: "COD",
      }),
      renderMail("newsletter-confirm", { confirmUrl: "https://shop.example.test/n?token=abc" }),
    ];
    for (const m of cases) {
      expect(m.subject).toMatch(/[\u0980-\u09FF]/);
      expect(m.html).toMatch(/lang="bn"/);
      expect(m.html).not.toContain("<script>");
      expect(m.text.length).toBeGreaterThan(10);
    }
    expect(cases[1].html).toContain("৩০ মিনিট");
  });
  it("neutralises non-http links", () => {
    const m = renderMail("verify-email", { fullName: "A", verifyUrl: "javascript:alert(1)", expiresInHours: 24 });
    expect(m.html).not.toContain("javascript:");
  });
  it("knows template names", () => {
    expect(isMailTemplate("verify-email")).toBe(true);
    expect(isMailTemplate("nope")).toBe(false);
  });
});

describe("mail transports", () => {
  it("defaults to outbox", () => {
    expect(createTransport({})).toBeInstanceOf(OutboxTransport);
  });
  it("smtp refuses to start without config and refuses to send when configured", async () => {
    expect(() => createTransport({ MAIL_TRANSPORT: "smtp" })).toThrow(/missing/);
    // Production without SMTP_HOST boots on the outbox (no real email sent) instead of refusing to start.
    expect(createTransport({ MAIL_TRANSPORT: "smtp", NODE_ENV: "production" })).toBeInstanceOf(OutboxTransport);
    expect(createTransport({ MAIL_TRANSPORT: "smtp", NODE_ENV: "production", SMTP_HOST: "  " })).toBeInstanceOf(OutboxTransport);
    const t = createTransport({
      MAIL_TRANSPORT: "smtp",
      SMTP_HOST: "smtp.example.test",
      SMTP_PORT: "587",
      MAIL_FROM: "no-reply@example.test",
    });
    expect(t).toBeInstanceOf(SmtpTransport);
    await expect(t.deliver({ to: "a@example.test", template: "x", subject: "s", html: "h", text: "t" })).rejects.toThrow(/not implemented/);
  });
  it("rejects unknown transports", () => {
    expect(() => createTransport({ MAIL_TRANSPORT: "carrier-pigeon" })).toThrow(/Unknown/);
  });
});

describe("MailService", () => {
  function make(transport: { name: "outbox" | "smtp"; deliver: jest.Mock }) {
    const prisma = { emailOutbox: { create: jest.fn().mockResolvedValue({ id: "m1" }), update: jest.fn().mockResolvedValue({}) } };
    const svc = new MailService(prisma as never, transport);
    jest.spyOn((svc as unknown as { logger: { error: () => void } }).logger, "error").mockImplementation(() => undefined);
    return { prisma, svc };
  }
  it("stores the message and marks it CAPTURED with the outbox transport", async () => {
    const { prisma, svc } = make({ name: "outbox", deliver: jest.fn().mockResolvedValue(false) });
    await expect(svc.send({ to: " A@Example.TEST ", template: "password-changed", data: { fullName: "A" } })).resolves.toEqual({
      id: "m1",
      status: "CAPTURED",
    });
    const data = prisma.emailOutbox.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ to: "a@example.test", template: "password-changed", status: "PENDING", transport: "outbox" });
    expect(prisma.emailOutbox.update.mock.calls[0][0].data).toMatchObject({ status: "CAPTURED", sentAt: null });
  });
  it("marks FAILED and does not throw when delivery fails", async () => {
    const { prisma, svc } = make({ name: "smtp", deliver: jest.fn().mockRejectedValue(new Error("boom")) });
    await expect(svc.send({ to: "a@example.test", template: "password-changed", data: { fullName: "A" } })).resolves.toEqual({
      id: "m1",
      status: "FAILED",
    });
    expect(prisma.emailOutbox.update.mock.calls[0][0].data).toMatchObject({ status: "FAILED", lastError: "boom" });
  });
});
