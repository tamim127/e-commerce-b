import { AuditService, scrubMetadata } from "./audit.service";
import type { PrismaService } from "../../prisma/prisma.service";

describe("AuditService", () => {
  it("scrubMetadata redacts secret keys at any depth", () => {
    expect(scrubMetadata({ password: "x", nested: { token: "t", ok: 1 }, list: [{ secret: "s" }], when: new Date(0) })).toEqual({
      password: "[Redacted]",
      nested: { token: "[Redacted]", ok: 1 },
      list: [{ secret: "[Redacted]" }],
      when: "1970-01-01T00:00:00.000Z",
    });
  });

  it("record() writes a row with truncated fields (tx client preferred)", async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { auditLog: { create: jest.fn() } } as unknown as PrismaService;
    const tx = { auditLog: { create } };
    await new AuditService(prisma).record(
      {
        actorId: "u1",
        action: "product.update",
        entityType: "Product",
        entityId: "p1",
        metadata: { password: "x" },
        userAgent: "a".repeat(600),
      },
      tx as never,
    );
    expect(create).toHaveBeenCalledTimes(1);
    const data = create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      actorId: "u1",
      action: "product.update",
      entityType: "Product",
      entityId: "p1",
      metadata: { password: "[Redacted]" },
    });
    expect(data.userAgent).toHaveLength(512);
  });
});
