import express from "express";
import request from "supertest";
import { clientIp } from "./client-ip";

/** FS-101 (unit): with TRUST_PROXY=1 two forwarded clients get separate keys; without trust, XFF is ignored. */
function appWithTrust(trust: boolean | number) {
  const app = express();
  app.set("trust proxy", trust);
  app.get("/ip", (req, res) => {
    res.json({ key: clientIp(req) });
  });
  return app;
}

describe("clientIp (FS-101 unit)", () => {
  describe("TRUST_PROXY=1 (TLS proxy appends the client address)", () => {
    const app = appWithTrust(1);

    it("gives two different X-Forwarded-For clients different throttle keys", async () => {
      const a = await request(app).get("/ip").set("X-Forwarded-For", "198.51.100.1");
      const b = await request(app).get("/ip").set("X-Forwarded-For", "198.51.100.2");
      expect(a.body.key).toBe("198.51.100.1");
      expect(b.body.key).toBe("198.51.100.2");
      expect(a.body.key).not.toBe(b.body.key);
    });

    it("keys on the address the proxy appended, not a forged left entry", async () => {
      const forged = await request(app).get("/ip").set("X-Forwarded-For", "9.9.9.9, 198.51.100.1");
      expect(forged.body.key).toBe("198.51.100.1");
    });

    it("maps IPv4-mapped IPv6 forms to the same key", async () => {
      expect(clientIp({ ip: "::ffff:203.0.113.7", socket: {} as never })).toBe("203.0.113.7");
    });
  });

  describe("TRUST_PROXY=false (default, no proxy trusted)", () => {
    const app = appWithTrust(false);

    it("ignores X-Forwarded-For so every forged value shares the socket key", async () => {
      const a = await request(app).get("/ip").set("X-Forwarded-For", "198.51.100.1");
      const b = await request(app).get("/ip").set("X-Forwarded-For", "198.51.100.2");
      expect(a.body.key).toBe(b.body.key);
      expect(a.body.key).not.toBe("198.51.100.1");
      expect(a.body.key).not.toBe("198.51.100.2");
    });
  });

  it("returns undefined for a request without ip or socket address", () => {
    expect(clientIp({ ip: undefined as unknown as string, socket: { remoteAddress: undefined } as never })).toBeUndefined();
  });
});
