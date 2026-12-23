import { Body, Controller, Get, Module, Param, Post, Query } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsEmail, IsInt, IsString, Min, ValidateNested } from "class-validator";
import { Public } from "../src/common/contracts";
import { PageQueryDto, toPage } from "../src/common/pagination";
import { IdempotencyService } from "../src/common/idempotency.service";
import { AuditService } from "../src/modules/audit/audit.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

class AddressDto {
  @IsString() city!: string;
}
class ProbeDto {
  @IsEmail() email!: string;
  @IsInt() @Min(1) quantity!: number;
  @ValidateNested() @Type(() => AddressDto) address!: AddressDto;
}

@Public()
@Controller("__probe")
class ProbeController {
  constructor(private readonly prisma: PrismaService) {}
  @Post()
  create(@Body() dto: ProbeDto) {
    return dto;
  }
  @Get("list")
  list(@Query() q: PageQueryDto) {
    return toPage([], 0, q);
  }
  @Get("boom")
  boom() {
    throw new Error("secret internal detail: password=hunter2");
  }
  @Get("prisma-missing/:id")
  async missing(@Param("id") id: string) {
    // P2025 from a real query: update a row that does not exist.
    return this.prisma.auditLog.update({ where: { id }, data: { action: "x" } });
  }
}

@Public()
@Controller("media")
class MediaProbeController {
  @Get("*path")
  get() {
    return { media: true };
  }
}

@Module({ controllers: [ProbeController, MediaProbeController] })
class ProbeModule {}

describe("Foundation (e2e)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ imports: [ProbeModule] });
    await truncateAll(t.prisma);
  });
  afterAll(async () => {
    await t?.close();
  });

  describe("health", () => {
    it("GET /health is unprefixed liveness", async () => {
      const res = await t.http().get("/health").expect(200);
      expect(res.body.status).toBe("ok");
    });
    it("GET /health/ready pings the database", async () => {
      const res = await t.http().get("/health/ready").expect(200);
      expect(res.body).toMatchObject({ status: "ok", checks: { database: { status: "up" } } });
    });
    it("/api/v1/health is not served (excluded from prefix)", async () => {
      await t.http().get("/api/v1/health").expect(404);
    });
  });

  describe("error shape", () => {
    it("unknown route -> 404 NOT_FOUND with Bengali message and requestId", async () => {
      const res = await t.http().get("/api/v1/does-not-exist").expect(404);
      expect(res.body.code).toBe("NOT_FOUND");
      expect(res.body.message).toMatch(/[\u0980-\u09FF]/);
      expect(res.body.requestId).toEqual(res.headers["x-request-id"]);
    });

    it("validation -> 400 VALIDATION_FAILED with fieldErrors (nested + forbidden props)", async () => {
      const res = await t
        .http()
        .post("/api/v1/__probe")
        .send({ email: "nope", quantity: 0, address: { city: 5 }, extra: true })
        .expect(400);
      expect(res.body.code).toBe("VALIDATION_FAILED");
      expect(Object.keys(res.body.fieldErrors).sort()).toEqual(["address.city", "email", "extra", "quantity"]);
      for (const msg of Object.values(res.body.fieldErrors)) expect(msg).toMatch(/[\u0980-\u09FF]/);
      expect(typeof res.body.requestId).toBe("string");
    });

    it("valid body passes and is transformed", async () => {
      const res = await t
        .http()
        .post("/api/v1/__probe")
        .send({ email: "a@example.test", quantity: 2, address: { city: "Dhaka" } })
        .expect(201);
      expect(res.body).toEqual({ email: "a@example.test", quantity: 2, address: { city: "Dhaka" } });
    });

    it("malformed JSON -> 400 BAD_REQUEST in the standard shape", async () => {
      const res = await t.http().post("/api/v1/__probe").set("Content-Type", "application/json").send('{"email":').expect(400);
      expect(res.body.code).toBe("BAD_REQUEST");
      expect(typeof res.body.requestId).toBe("string");
    });

    it("unknown error -> 500 INTERNAL without leaking internals", async () => {
      const res = await t.http().get("/api/v1/__probe/boom").expect(500);
      expect(res.body.code).toBe("INTERNAL");
      expect(JSON.stringify(res.body)).not.toContain("hunter2");
      expect(JSON.stringify(res.body)).not.toContain("stack");
    });

    it("Prisma P2025 -> 404 NOT_FOUND", async () => {
      const res = await t.http().get("/api/v1/__probe/prisma-missing/00000000-0000-4000-8000-000000000000").expect(404);
      expect(res.body.code).toBe("NOT_FOUND");
    });
  });

  describe("pagination query", () => {
    it("defaults page=1 pageSize=20", async () => {
      const res = await t.http().get("/api/v1/__probe/list").expect(200);
      expect(res.body).toEqual({ items: [], total: 0, page: 1, pageSize: 20 });
    });
    it("rejects pageSize > 100", async () => {
      const res = await t.http().get("/api/v1/__probe/list?pageSize=101").expect(400);
      expect(res.body.fieldErrors.pageSize).toBeDefined();
    });
  });

  describe("request id", () => {
    it("echoes a safe incoming X-Request-Id", async () => {
      const res = await t.http().get("/health").set("X-Request-Id", "abc-123").expect(200);
      expect(res.headers["x-request-id"]).toBe("abc-123");
    });
    it("replaces an unsafe X-Request-Id with a generated UUID", async () => {
      const res = await t.http().get("/health").set("X-Request-Id", "bad id;<script>").expect(200);
      expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  describe("security headers and CORS", () => {
    it("sets helmet headers and hides x-powered-by", async () => {
      const res = await t.http().get("/health").expect(200);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["content-security-policy"]).toBeDefined();
      expect(res.headers["x-frame-options"]).toBeDefined();
      expect(res.headers["x-powered-by"]).toBeUndefined();
    });
    it("allows the configured web origin with credentials", async () => {
      const res = await t
        .http()
        .options("/api/v1/__probe")
        .set("Origin", "http://localhost:3000")
        .set("Access-Control-Request-Method", "POST")
        .expect(204);
      expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
      expect(res.headers["access-control-allow-credentials"]).toBe("true");
    });
    it("does not allow a foreign origin", async () => {
      const res = await t.http().get("/health").set("Origin", "https://evil.example").expect(200);
      expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    });
  });

  describe("routing", () => {
    it("media/* is served without the api/v1 prefix", async () => {
      const res = await t.http().get("/media/products/a.webp").expect(200);
      expect(res.body).toEqual({ media: true });
    });
    it("OpenAPI JSON is served at /api/docs-json with the kb_session cookie scheme", async () => {
      const res = await t.http().get("/api/docs-json").expect(200);
      expect(res.body.openapi).toMatch(/^3\./);
      expect(res.body.components.securitySchemes.kb_session).toMatchObject({ type: "apiKey", in: "cookie", name: "kb_session" });
      expect(res.body.paths["/health"]).toBeDefined();
    });
    it("Swagger UI is served at /api/docs", async () => {
      const res = await t.http().get("/api/docs").redirects(1).expect(200);
      expect(res.text).toContain("swagger");
    });
  });
  describe("IdempotencyService (real DB)", () => {
    let svc: IdempotencyService;
    beforeAll(() => {
      svc = t.app.get(IdempotencyService);
    });

    it("runs once and replays the stored response for the same key + hash", async () => {
      const handler = jest.fn().mockResolvedValue({ orderNumber: "KB-1", at: new Date("2026-01-01T00:00:00Z") });
      const a = await svc.execute("key-replay-0001", "POST /test", "h1", handler);
      const b = await svc.execute("key-replay-0001", "POST /test", "h1", handler);
      expect(handler).toHaveBeenCalledTimes(1);
      expect(a).toEqual({ orderNumber: "KB-1", at: "2026-01-01T00:00:00.000Z" });
      expect(b).toEqual(a);
    });

    it("same key + different hash -> 409 IDEMPOTENCY_CONFLICT; other scope is independent", async () => {
      await svc.execute("key-conflict-01", "POST /test", "h1", async () => ({ ok: 1 }));
      await expect(svc.execute("key-conflict-01", "POST /test", "h2", async () => ({ ok: 2 }))).rejects.toMatchObject({
        code: "IDEMPOTENCY_CONFLICT",
      });
      await expect(svc.execute("key-conflict-01", "POST /other", "h2", async () => ({ ok: 3 }))).resolves.toEqual({ ok: 3 });
    });

    it("concurrent duplicates run the handler once", async () => {
      let calls = 0;
      const handler = async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 200));
        return { n: calls };
      };
      const results = await Promise.allSettled(
        Array.from({ length: 5 }, () => svc.execute("key-concurrent-1", "POST /test", "h", handler)),
      );
      expect(calls).toBe(1);
      const ok = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      expect(ok.length).toBeGreaterThanOrEqual(1);
      for (const r of rejected) expect(r.reason).toMatchObject({ code: "IDEMPOTENCY_IN_PROGRESS" });
      await expect(svc.execute("key-concurrent-1", "POST /test", "h", handler)).resolves.toEqual({ n: 1 });
    });

    it("releases the key when the handler fails so a retry can succeed", async () => {
      await expect(svc.execute("key-failure-001", "POST /test", "h", async () => Promise.reject(new Error("boom")))).rejects.toThrow(
        "boom",
      );
      await expect(svc.execute("key-failure-001", "POST /test", "h", async () => ({ ok: true }))).resolves.toEqual({ ok: true });
    });
  });

  describe("AuditService (real DB)", () => {
    it("records an entry", async () => {
      await t.app
        .get(AuditService)
        .record({ actorId: null, action: "test.probe", entityType: "Probe", entityId: "1", metadata: { token: "x", a: 1 } });
      const row = await t.prisma.auditLog.findFirstOrThrow({ where: { action: "test.probe" } });
      expect(row.metadata).toEqual({ token: "[Redacted]", a: 1 });
    });
  });
});
