import { IsIn, IsString } from "class-validator";
import { buildAppConfig, parseTrustProxy } from "./app.config";
import { EnvValidationError, validateEnv } from "./validate-env";

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };

describe("app config", () => {
  it("applies defaults", () => {
    const c = buildAppConfig(base);
    expect(c).toMatchObject({
      nodeEnv: "development",
      port: 4000,
      webOrigins: ["http://localhost:3000"],
      cookieSecure: false,
      swaggerEnabled: true,
      mailTransport: "outbox",
      trustProxy: false,
      throttle: { enabled: true, global: { limit: 120, ttlMs: 60000 }, auth: { limit: 5, ttlMs: 60000 } },
    });
  });

  it("derives production defaults", () => {
    const c = buildAppConfig({ ...base, NODE_ENV: "production" });
    expect(c.cookieSecure).toBe(true);
    expect(c.swaggerEnabled).toBe(false);
    expect(c.logPretty).toBe(false);
  });

  it("parses strings", () => {
    const c = buildAppConfig({
      ...base,
      PORT: "4101",
      COOKIE_SECURE: "true",
      WEB_ORIGIN: "http://a.test, https://b.test",
      TRUST_PROXY: "1",
      APP_URL: "https://x.test/",
    });
    expect(c.port).toBe(4101);
    expect(c.cookieSecure).toBe(true);
    expect(c.webOrigins).toEqual(["http://a.test", "https://b.test"]);
    expect(c.trustProxy).toBe(1);
    expect(c.appUrl).toBe("https://x.test");
  });

  it("treats empty strings as unset", () => {
    expect(buildAppConfig({ ...base, PORT: "" }).port).toBe(4000);
  });

  it("fails fast listing every problem", () => {
    try {
      buildAppConfig({ PORT: "abc", NODE_ENV: "staging", WEB_ORIGIN: "not a url" });
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      const msg = (e as Error).message;
      expect(msg).toContain("DATABASE_URL");
      expect(msg).toContain("PORT");
      expect(msg).toContain("NODE_ENV");
      expect(msg).toContain("WEB_ORIGIN");
    }
  });

  it("parseTrustProxy", () => {
    expect(parseTrustProxy("true")).toBe(true);
    expect(parseTrustProxy("false")).toBe(false);
    expect(parseTrustProxy("2")).toBe(2);
    expect(parseTrustProxy("10.0.0.0/8")).toBe("10.0.0.0/8");
  });

  it("validateEnv works for module env classes", () => {
    class ModEnv {
      @IsIn(["a", "b"]) MODE: string = "a";
      @IsString() REQUIRED!: string;
    }
    expect(validateEnv(ModEnv, { REQUIRED: "x" }).MODE).toBe("a");
    expect(() => validateEnv(ModEnv, {}, "mod")).toThrow(/mod.*REQUIRED/s);
  });
});
