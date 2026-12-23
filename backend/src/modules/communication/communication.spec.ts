import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { canTransitionContact, hashToken, maskEmail, newToken } from "./communication.rules";
import { CommunicationService } from "./communication.service";
import { ContactDto } from "./dto/communication.dto";

describe("communication rules", () => {
  it("contact workflow transitions", () => {
    expect(canTransitionContact("NEW", "IN_PROGRESS")).toBe(true);
    expect(canTransitionContact("NEW", "SPAM")).toBe(true);
    expect(canTransitionContact("RESOLVED", "NEW")).toBe(false);
    expect(canTransitionContact("SPAM", "RESOLVED")).toBe(false);
    expect(canTransitionContact("RESOLVED", "RESOLVED")).toBe(true);
  });
  it("tokens are random and only the hash is comparable", () => {
    const a = newToken();
    const b = newToken();
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashToken(a.token));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it("masks emails", () => {
    expect(maskEmail("rahim@example.test")).toBe("ra***@example.test");
  });
});

describe("ContactDto", () => {
  const ok = { name: "রহিম", email: "Rahim@Example.test", subject: "অর্ডার", message: "আমার অর্ডার কবে আসবে জানাবেন?" };
  const run = (b: object) => {
    const dto = plainToInstance(ContactDto, b);
    return { dto, errors: validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property) };
  };
  it("lower-cases email and normalises +880 phones", () => {
    const { dto, errors } = run({ ...ok, phone: "+880 1712-345678" });
    expect(errors).toEqual([]);
    expect(dto.email).toBe("rahim@example.test");
    expect(dto.phone).toBe("01712345678");
  });
  it("rejects short messages and invalid phones", () => {
    expect(run({ ...ok, message: "hi" }).errors).toContain("message");
    expect(run({ ...ok, phone: "12345" }).errors).toContain("phone");
  });
});

describe("CommunicationService", () => {
  function setup(existing: unknown = null) {
    const prisma = {
      contactSubmission: { create: jest.fn().mockResolvedValue({}) },
      newsletterSubscriber: {
        findUnique: jest.fn().mockResolvedValue(existing),
        upsert: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const audit = { record: jest.fn() };
    const mail = { send: jest.fn().mockResolvedValue({ id: "m1", status: "CAPTURED" }) };
    const svc = new CommunicationService(prisma as never, audit as never, mail as never, { appUrl: "http://localhost:3000" } as never);
    return { svc, prisma, mail };
  }

  it("drops honeypot contact submissions but answers the same", async () => {
    const { svc, prisma } = setup();
    await expect(
      svc.submitContact({ name: "x", email: "a@b.c", subject: "s", message: "m".repeat(10), website: "http://spam" }, {}),
    ).resolves.toEqual({
      status: "received",
    });
    expect(prisma.contactSubmission.create).not.toHaveBeenCalled();
  });

  it("sends a double opt-in mail with a hashed token stored", async () => {
    const { svc, prisma, mail } = setup();
    await svc.subscribe({ email: "new@example.test" }, { ip: "1.2.3.4" });
    const upsert = prisma.newsletterSubscriber.upsert.mock.calls[0][0];
    expect(upsert.create.status).toBe("PENDING");
    const url: string = mail.send.mock.calls[0][0].data.confirmUrl;
    expect(url.startsWith("http://localhost:3000/newsletter/confirm?token=")).toBe(true);
    const token = decodeURIComponent(url.split("token=")[1]);
    expect(upsert.create.confirmTokenHash).toBe(hashToken(token));
  });

  it("does not mail already confirmed subscribers", async () => {
    const { svc, mail } = setup({ id: "s1", status: "CONFIRMED" });
    await expect(svc.subscribe({ email: "c@example.test" }, {})).resolves.toEqual({ status: "pending_confirmation" });
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("rejects expired confirmation tokens", async () => {
    const { svc } = setup({ id: "s1", status: "PENDING", email: "a@example.test", confirmTokenExpiresAt: new Date(Date.now() - 1000) });
    await expect(svc.confirm("x".repeat(43))).rejects.toMatchObject({ code: "TOKEN_INVALID" });
  });
});
