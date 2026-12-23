import { Agent, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createTestApp, type TestApp } from "./helpers";

/**
 * FS-003: the API must keep idle keep-alive sockets open longer than the proxy in front of it (Next rewrite proxy,
 * load balancer). With Node's default 5 s the API closed sockets the proxy reused -> ECONNRESET -> 500.
 */
describe("HTTP server timeouts (e2e, FS-003)", () => {
  let t: TestApp;
  let server: Server;
  let port: number;
  beforeAll(async () => {
    t = await createTestApp({ env: { THROTTLE_GLOBAL_LIMIT: "10000" } });
    server = t.app.getHttpServer() as Server;
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => t.close());

  it("uses keepAliveTimeout 65 s and headersTimeout 66 s by default", () => {
    expect(server.keepAliveTimeout).toBe(65_000);
    expect(server.headersTimeout).toBe(66_000);
  });

  it("reuses an idle keep-alive socket after more than Node's 5 s default without a reset", async () => {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    const get = () =>
      new Promise<{ status: number; socket: unknown }>((resolve, reject) => {
        const req = httpRequest({ host: "127.0.0.1", port, path: "/health", agent }, (res) => {
          res.resume();
          res.on("end", () => resolve({ status: res.statusCode ?? 0, socket: req.socket }));
        });
        req.on("error", reject);
        req.end();
      });
    try {
      const first = await get();
      expect(first.status).toBe(200);
      await new Promise((r) => setTimeout(r, 6_000));
      const second = await get();
      expect(second.status).toBe(200);
      expect(second.socket).toBe(first.socket); // same socket: the API did not close it while idle
    } finally {
      agent.destroy();
    }
  }, 20_000);
});
