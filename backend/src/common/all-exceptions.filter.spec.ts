import { BadRequestException, ForbiddenException, HttpStatus, NotFoundException, type ArgumentsHost } from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import { AllExceptionsFilter, normalizeException } from "./all-exceptions.filter";
import { AppError } from "./contracts";

function prismaError(code: string) {
  const e = new Error("Invalid `prisma.user.create()` invocation: secret detail") as Error & { code: string };
  e.name = "PrismaClientKnownRequestError";
  e.code = code;
  return e;
}

describe("normalizeException", () => {
  it("passes AppError through with fieldErrors and details", () => {
    const n = normalizeException(new AppError(409, "OUT_OF_STOCK", "স্টক নেই", { details: { lines: [1] }, fieldErrors: { q: "x" } }));
    expect(n).toEqual({ status: 409, code: "OUT_OF_STOCK", message: "স্টক নেই", fieldErrors: { q: "x" }, details: { lines: [1] } });
  });

  it.each([
    [new NotFoundException("Cannot GET /x"), 404, "NOT_FOUND"],
    [new ForbiddenException(), 403, "FORBIDDEN"],
    [new BadRequestException("bad"), 400, "BAD_REQUEST"],
    [new ThrottlerException(), 429, "RATE_LIMITED"],
  ])("maps HttpException %#", (err, status, code) => {
    const n = normalizeException(err);
    expect(n.status).toBe(status);
    expect(n.code).toBe(code);
    expect(n.message).toMatch(/[\u0980-\u09FF]/);
  });

  it.each([
    ["P2002", 409, "CONFLICT"],
    ["P2003", 409, "CONFLICT"],
    ["P2025", 404, "NOT_FOUND"],
  ])("maps Prisma %s", (code, status, appCode) => {
    const n = normalizeException(prismaError(code));
    expect(n).toMatchObject({ status, code: appCode });
    expect(n.message).not.toContain("secret");
  });

  it("maps unknown Prisma codes and plain errors to 500 INTERNAL", () => {
    expect(normalizeException(prismaError("P1001")).code).toBe("INTERNAL");
    expect(normalizeException(new Error("db password=x")).code).toBe("INTERNAL");
    expect(normalizeException("string thrown").status).toBe(500);
  });

  it("maps body-parser errors", () => {
    const e = Object.assign(new Error("Unexpected token"), { status: 400, type: "entity.parse.failed" });
    expect(normalizeException(e)).toMatchObject({ status: 400, code: "BAD_REQUEST" });
    const big = Object.assign(new Error("too large"), { status: 413, type: "entity.too.large" });
    expect(normalizeException(big)).toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
  });
});

describe("AllExceptionsFilter", () => {
  function host(req: Record<string, unknown>) {
    const res = {
      headersSent: false,
      statusCode: 0,
      body: undefined as unknown,
      headers: {} as Record<string, string>,
      setHeader(k: string, v: string) {
        this.headers[k] = v;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(b: unknown) {
        this.body = b;
        return this;
      },
    };
    const h = {
      getType: () => "http",
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    } as unknown as ArgumentsHost;
    return { h, res };
  }

  it("writes { code, message, requestId } using the request id", () => {
    const { h, res } = host({ id: "req-1", headers: {}, method: "GET", path: "/x" });
    new AllExceptionsFilter().catch(new NotFoundException(), h);
    expect(res.statusCode).toBe(HttpStatus.NOT_FOUND);
    expect(res.body).toEqual({ code: "NOT_FOUND", message: expect.any(String), requestId: "req-1" });
  });

  it("omits empty fieldErrors", () => {
    const { h, res } = host({ id: "r", headers: {} });
    new AllExceptionsFilter().catch(new AppError(400, "X", "ভুল", { fieldErrors: {} }), h);
    expect(res.body).toEqual({ code: "X", message: "ভুল", requestId: "r" });
  });
});

describe("database overload", () => {
  it.each([
    [new Error("timeout exceeded when trying to connect")],
    [Object.assign(new Error("x"), { code: "P2024" })],
    [Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" })],
    [new Error("wrapped", { cause: Object.assign(new Error("sorry, too many clients already"), { code: "53300" }) })],
  ])("is answered 503 SERVICE_UNAVAILABLE (not 500): %#", (err) => {
    const n = normalizeException(err);
    expect(n.status).toBe(503);
    expect(n.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("sends Retry-After with the 503 and keeps ordinary errors at 500", () => {
    expect(normalizeException(new Error("boom")).status).toBe(500);
    const headers: Record<string, string> = {};
    const res = {
      statusCode: 0,
      headersSent: false,
      getHeader: (k: string) => headers[k],
      setHeader: (k: string, v: string) => (headers[k] = v),
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json: () => res,
    };
    const h = {
      getType: () => "http",
      switchToHttp: () => ({ getRequest: () => ({ id: "r", headers: {}, method: "GET", path: "/x" }), getResponse: () => res }),
    } as unknown as ArgumentsHost;
    new AllExceptionsFilter().catch(new Error("timeout exceeded when trying to connect"), h);
    expect(res.statusCode).toBe(503);
    expect(headers["Retry-After"]).toBe("3");
  });
});
